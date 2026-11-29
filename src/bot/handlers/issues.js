'use strict';
const path = require('path');
const fs = require('fs');
const { getDb } = require('../../db/init');
const { getIstDateTime } = require('./attendance');
const { operatorMenuKeyboard } = require('./production');

const UPLOAD_DIR = path.join(__dirname, '../../uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function getOperatorUserId(db, staff) {
  const user = db.prepare('SELECT id FROM users WHERE LOWER(name) = LOWER(?) AND is_active = 1').get(staff.name);
  if (user) return user.id;
  const fallback = db.prepare("SELECT id FROM users WHERE role = 'operator' AND is_active = 1 ORDER BY id LIMIT 1").get();
  return fallback ? fallback.id : 1;
}

function getOwnerAndSupervisorChats(db) {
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

async function notifyAlerts(bot, db, excludeChatId, messageText) {
  const recipients = getOwnerAndSupervisorChats(db);
  for (const rChat of recipients) {
    if (rChat !== String(excludeChatId)) {
      await bot.sendMessage(rChat, messageText, { parse_mode: 'Markdown' }).catch(() => {});
    }
  }
}

async function handleCallback(bot, query, staff) {
  const data = query.data || '';
  const chatId = String(query.message.chat.id);
  const db = getDb();
  const role = String(staff.role || '').toLowerCase();

  const isIssueAction = data === 'menu:issue' || data.startsWith('iss:');
  const isStockAction = data === 'menu:stock_low' || data.startsWith('stock:');
  if (!isIssueAction && !isStockAction) return false;

  if (isIssueAction && !['operator', 'supervisor'].includes(role)) {
    await bot.answerCallbackQuery(query.id, { text: 'This action is not available for your role.' });
    await bot.sendMessage(chatId, '❌ This action is not available for your role.');
    return true;
  }
  if (isStockAction && role !== 'operator') {
    await bot.answerCallbackQuery(query.id, { text: 'This action is not available for your role.' });
    await bot.sendMessage(chatId, '❌ This action is not available for your role.');
    return true;
  }

  if (data === 'menu:issue') {
    await bot.answerCallbackQuery(query.id);
    // Strict: ONLY Machine breakdown, Power cut, Other (no thread/needle break)
    await bot.sendMessage(chatId, '🚨 *Machine Problem*\nSelect problem type:', {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [
          [{ text: '🔧 Machine breakdown', callback_data: 'iss:type:Machine breakdown' }],
          [{ text: '⚡ Power cut',         callback_data: 'iss:type:Power cut' }],
          [{ text: '📝 Other',             callback_data: 'iss:type:Other' }],
        ],
      },
    });
    return true;
  }

  if (data.startsWith('iss:type:')) {
    const issueType = data.slice('iss:type:'.length);
    await bot.answerCallbackQuery(query.id);
    const machines = db.prepare('SELECT id, name FROM machines WHERE is_active = 1 ORDER BY name').all();
    const buttons = machines.map(m => [{ text: m.name, callback_data: `iss:machine:${m.id}` }]);
    setState(db, chatId, 'iss_machine', { issue_type: issueType });
    await bot.sendMessage(chatId, `Problem: *${issueType}*\nWhich machine?`, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: buttons },
    });
    return true;
  }

  if (data.startsWith('iss:machine:')) {
    const machineId = parseInt(data.split(':')[2], 10);
    const st = getState(db, chatId);
    const machine = db.prepare('SELECT id, name FROM machines WHERE id = ?').get(machineId);
    if (!machine || !st) return true;
    await bot.answerCallbackQuery(query.id);

    setState(db, chatId, 'iss_note_or_photo', {
      issue_type: st.data.issue_type,
      machine_id: machine.id,
      machine_name: machine.name,
    });
    await bot.sendMessage(
      chatId,
      `Machine: *${machine.name}* (${st.data.issue_type})\nPlease type a short note, or send a photo (with optional caption):`,
      { parse_mode: 'Markdown' }
    );
    return true;
  }

  if (data === 'menu:stock_low') {
    await bot.answerCallbackQuery(query.id);
    await bot.sendMessage(chatId, '📦 *Stock Low Alert*\nWhich item is low?', {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [
          [
            { text: '🧵 Thread',  callback_data: 'stock:Thread' },
            { text: '📄 Backing', callback_data: 'stock:Backing' },
          ],
          [
            { text: '🪡 Bobbin',  callback_data: 'stock:Bobbin' },
            { text: '🛢️ Oil',     callback_data: 'stock:Oil' },
          ],
          [
            { text: '📦 Other',   callback_data: 'stock:Other' },
          ],
        ],
      },
    });
    return true;
  }

  if (data.startsWith('stock:')) {
    const item = data.slice('stock:'.length);
    await bot.answerCallbackQuery(query.id);
    const { date } = getIstDateTime();
    const firstMachine = db.prepare('SELECT id FROM machines WHERE is_active = 1 ORDER BY id LIMIT 1').get();
    const operatorUserId = getOperatorUserId(db, staff);

    db.prepare(
      `INSERT INTO issues (machine_id, operator_id, shift, date, issue_type, note)
       VALUES (?, ?, ?, ?, 'Stock low', ?)`
    ).run(firstMachine ? firstMachine.id : 1, operatorUserId, staff.shift, date, `Stock low: ${item}`);

    db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
      chatId, 'stock_low_alert', JSON.stringify({ item, by: staff.name, date })
    );

    await bot.sendMessage(chatId, `📦 Stock-low alert sent for *${item}*!`, {
      parse_mode: 'Markdown',
      reply_markup: operatorMenuKeyboard(),
    });
    await notifyAlerts(
      bot,
      db,
      chatId,
      `📦 *Stock Low Alert!*\nItem: *${item}*\nReported by: ${staff.name} (${staff.shift} shift)`
    );
    return true;
  }

  return false;
}

async function saveIssueFromBot(bot, chatId, staff, st, note, photoPath) {
  const db = getDb();
  const { date } = getIstDateTime();
  const operatorUserId = getOperatorUserId(db, staff);

  db.prepare(
    `INSERT INTO issues (machine_id, operator_id, shift, date, issue_type, note, photo_path)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(st.data.machine_id, operatorUserId, staff.shift, date, st.data.issue_type, note || null, photoPath || null);

  db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
    chatId,
    'issue_reported',
    JSON.stringify({ machine: st.data.machine_name, issue_type: st.data.issue_type, note, photoPath })
  );
  clearState(db, chatId);

  await bot.sendMessage(
    chatId,
    `🚨 Issue reported for *${st.data.machine_name}* (${st.data.issue_type}). Owner & supervisor notified!`,
    { parse_mode: 'Markdown', reply_markup: operatorMenuKeyboard() }
  );

  await notifyAlerts(
    bot,
    db,
    chatId,
    `🚨 *Machine Issue Reported!*\nMachine: *${st.data.machine_name}*\nType: ${st.data.issue_type}\nBy: ${staff.name} (${staff.shift} shift)\nNote: ${note || '—'}${photoPath ? '\n📷 Photo attached (see dashboard)' : ''}`
  );
}

async function handleMessage(bot, msg, staff) {
  const chatId = String(msg.chat.id);
  const db = getDb();
  const st = getState(db, chatId);
  if (!st || st.state !== 'iss_note_or_photo') return false;

  let photoPath = null;
  if (msg.photo && msg.photo.length > 0 && typeof bot.downloadFile === 'function') {
    try {
      const largest = msg.photo[msg.photo.length - 1];
      const downloaded = await bot.downloadFile(largest.file_id, UPLOAD_DIR);
      const basename = path.basename(downloaded);
      photoPath = `/uploads/${basename}`;
    } catch (err) {
      console.error('[Bot/Issues] photo download error:', err.message);
    }
  }

  const note = (msg.caption || msg.text || '').trim();
  await saveIssueFromBot(bot, chatId, staff, st, note, photoPath);
  return true;
}

function register() {
  // Handled via central router in bot/index.js
}

module.exports = { register, handleCallback, handleMessage };
