'use strict';
const { getDb } = require('../../db/init');
const { operatorMenuKeyboard } = require('./production');

function getApproverChats(db) {
  const fromUsers = db.prepare(
    "SELECT telegram_chat_id FROM users WHERE role IN ('owner','supervisor') AND telegram_chat_id IS NOT NULL"
  ).all().map(r => String(r.telegram_chat_id));
  const fromStaff = db.prepare(
    "SELECT telegram_chat_id FROM staff WHERE role IN ('owner','supervisor') AND telegram_chat_id IS NOT NULL AND is_active = 1"
  ).all().map(r => String(r.telegram_chat_id));
  return [...new Set([...fromUsers, ...fromStaff])];
}

function setState(db, chatId, state, data = {}) {
  db.prepare(`
    INSERT INTO bot_states (chat_id, state, data, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(chat_id) DO UPDATE SET state = excluded.state, data = excluded.data, updated_at = datetime('now')
  `).run(String(chatId), state, JSON.stringify(data));
}

function getState(db, chatId) {
  const row = db.prepare('SELECT state, data FROM bot_states WHERE chat_id = ?').get(String(chatId));
  if (!row) return null;
  let data = {};
  try { data = JSON.parse(row.data || '{}'); } catch { data = {}; }
  return { state: row.state, data };
}

function clearState(db, chatId) {
  db.prepare('DELETE FROM bot_states WHERE chat_id = ?').run(String(chatId));
}

async function handleCallback(bot, query, staff) {
  const data = query.data || '';
  const chatId = String(query.message.chat.id);
  const db = getDb();
  const role = String(staff.role || '').toLowerCase();

  if (data === 'menu:leave') {
    if (role === 'owner') {
      await bot.answerCallbackQuery(query.id, { text: 'This action is not available for your role.' });
      await bot.sendMessage(chatId, '❌ This action is not available for your role.');
      return true;
    }
    await bot.answerCallbackQuery(query.id);
    setState(db, chatId, 'leave_dates', {});
    await bot.sendMessage(
      chatId,
      '🏖️ *Request Leave*\nPlease enter the date(s) (e.g. `2026-11-28` or `2026-11-28, 2026-11-29`):',
      { parse_mode: 'Markdown' }
    );
    return true;
  }

  if (data.startsWith('leave:approve:') || data.startsWith('leave:reject:')) {
    const [, decision, leaveIdStr] = data.split(':');
    const leaveId = parseInt(leaveIdStr, 10);
    if (!['owner', 'supervisor'].includes(staff.role)) {
      await bot.answerCallbackQuery(query.id, { text: 'Only owner or supervisor can review leave.' });
      return true;
    }

    const leave = db.prepare(`
      SELECT lr.*, s.name AS staff_name, s.telegram_chat_id AS staff_chat_id, s.shift AS staff_shift
      FROM leave_requests lr
      JOIN staff s ON s.id = lr.staff_id
      WHERE lr.id = ?
    `).get(leaveId);
    if (!leave) return true;

    const status = decision === 'approve' ? 'approved' : 'rejected';
    const reviewer = db.prepare('SELECT id FROM users WHERE LOWER(name) = LOWER(?)').get(staff.name);
    db.prepare('UPDATE leave_requests SET status = ?, reviewed_by = ? WHERE id = ?')
      .run(status, reviewer ? reviewer.id : null, leaveId);

    if (status === 'approved') {
      const dateList = String(leave.dates).split(',').map(d => d.trim()).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
      for (const d of dateList) {
        db.prepare(`
          INSERT INTO attendance (staff_id, date, shift, status, source, timestamp)
          VALUES (?, ?, ?, 'absent', 'bot', datetime('now'))
          ON CONFLICT(staff_id, date, shift) DO UPDATE SET status = 'absent', timestamp = datetime('now')
        `).run(leave.staff_id, d, leave.staff_shift);
      }
    }

    db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
      chatId, `leave_${status}`, JSON.stringify({ leave_id: leaveId, by: staff.name })
    );

    await bot.answerCallbackQuery(query.id, { text: `Leave ${status}` });
    await bot.sendMessage(chatId, `✅ Leave #${leaveId} for *${leave.staff_name}* marked *${status.toUpperCase()}*.`, {
      parse_mode: 'Markdown',
    });

    if (leave.staff_chat_id) {
      const icon = status === 'approved' ? '✅' : '❌';
      await bot.sendMessage(
        leave.staff_chat_id,
        `${icon} Your leave request for *${leave.dates}* has been *${status.toUpperCase()}* by ${staff.name}.`,
        { parse_mode: 'Markdown' }
      ).catch(() => {});
    }
    return true;
  }

  return false;
}

async function handleText(bot, msg, staff) {
  const chatId = String(msg.chat.id);
  const text = (msg.text || '').trim();
  const db = getDb();
  const st = getState(db, chatId);
  if (!st || !st.state.startsWith('leave_')) return false;

  if (st.state === 'leave_dates') {
    setState(db, chatId, 'leave_note', { dates: text });
    await bot.sendMessage(chatId, 'Optional note/reason (or send `skip`):', { parse_mode: 'Markdown' });
    return true;
  }

  if (st.state === 'leave_note') {
    const note = text.toLowerCase() === 'skip' ? null : text;
    const result = db.prepare('INSERT INTO leave_requests (staff_id, dates, note) VALUES (?, ?, ?)')
      .run(staff.id, st.data.dates, note);
    const leaveId = result.lastInsertRowid;

    db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
      chatId, 'leave_requested', JSON.stringify({ leave_id: leaveId, dates: st.data.dates })
    );
    clearState(db, chatId);

    await bot.sendMessage(chatId, `✅ Leave request submitted for *${st.data.dates}*.`, {
      parse_mode: 'Markdown',
      reply_markup: operatorMenuKeyboard(),
    });

    const approvers = getApproverChats(db);
    for (const aChat of approvers) {
      await bot.sendMessage(
        aChat,
        `🏖️ *Leave Request #${leaveId}*\nStaff: *${staff.name}* (${staff.shift} shift)\nDates: ${st.data.dates}\nNote: ${note || '—'}`,
        {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [[
              { text: '✅ Approve', callback_data: `leave:approve:${leaveId}` },
              { text: '❌ Reject',  callback_data: `leave:reject:${leaveId}` },
            ]],
          },
        }
      ).catch(() => {});
    }
    return true;
  }

  return false;
}

function register() {
  // Handled via central router in bot/index.js
}

module.exports = { register, handleCallback, handleText };
