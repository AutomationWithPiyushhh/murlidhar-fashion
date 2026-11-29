'use strict';
const { getDb } = require('../../db/init');

function getIstDateTime() {
  const now = new Date();
  const date = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD
  const time = now.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }); // HH:MM
  return { date, time };
}

function attendanceKeyboard(date, shift) {
  return {
    inline_keyboard: [
      [
        { text: '✅ Present', callback_data: `att:present:${date}:${shift}` },
        { text: '❌ Absent',  callback_data: `att:absent:${date}:${shift}` },
      ],
    ],
  };
}

/**
 * Send attendance prompt to all active linked staff rostered for `shift` on `date`.
 */
async function sendAttendancePrompts(bot, shift, dateOverride) {
  const db = getDb();
  const date = dateOverride || getIstDateTime().date;

  // Respect daily roster_overrides first, else default staff.shift
  const staffList = db.prepare(`
    SELECT s.id, s.name, s.telegram_chat_id, COALESCE(ro.shift, s.shift) AS effective_shift
    FROM staff s
    LEFT JOIN roster_overrides ro ON ro.staff_id = s.id AND ro.date = ?
    WHERE s.is_active = 1
      AND LOWER(s.role) != 'owner'
      AND s.telegram_chat_id IS NOT NULL
      AND COALESCE(ro.shift, s.shift) = ?
  `).all(date, shift);

  let sentCount = 0;
  for (const s of staffList) {
    // Skip if already prompted today for this shift
    const alreadyPrompted = db.prepare(`
      SELECT id FROM bot_log
      WHERE chat_id = ? AND action = 'attendance_prompt_sent'
        AND json_extract(data, '$.date') = ? AND json_extract(data, '$.shift') = ?
    `).get(String(s.telegram_chat_id), date, shift);

    if (alreadyPrompted) continue;

    const greeting = shift === 'day' ? 'Good morning' : 'Good evening';
    const text = `${greeting} ${s.name}, are you present for today's ${shift} shift?`;

    try {
      if (bot) {
        await bot.sendMessage(s.telegram_chat_id, text, {
          reply_markup: attendanceKeyboard(date, shift),
        });
      }
      db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
        String(s.telegram_chat_id),
        'attendance_prompt_sent',
        JSON.stringify({ staff_id: s.id, date, shift, sent_at: Date.now() })
      );
      sentCount++;
    } catch (err) {
      console.error(`[Bot/Attendance] Failed to prompt ${s.name}:`, err.message);
    }
  }
  return sentCount;
}

/**
 * Handle inline button tap: att:present:YYYY-MM-DD:day or att:absent:...
 */
async function handleCallback(bot, query) {
  const data = query.data || '';
  if (!data.startsWith('att:')) return false;

  const [, status, date, shift] = data.split(':');
  if (!['present', 'absent'].includes(status) || !date || !shift) return true;

  const chatId = String(query.message.chat.id);
  const db = getDb();
  const staff = db.prepare('SELECT * FROM staff WHERE telegram_chat_id = ? AND is_active = 1').get(chatId);
  if (!staff) {
    if (bot) await bot.answerCallbackQuery(query.id, { text: 'Account not linked.' });
    return true;
  }

  const existing = db.prepare(
    'SELECT id, status FROM attendance WHERE staff_id = ? AND date = ? AND shift = ?'
  ).get(staff.id, date, shift);

  if (existing) {
    const oldStatus = existing.status;
    db.prepare("UPDATE attendance SET status = ?, source = ?, timestamp = datetime('now') WHERE id = ?")
      .run(status, 'bot', existing.id);
    if (oldStatus !== status) {
      db.prepare(
        'INSERT INTO attendance_log (attendance_id, old_status, new_status, changed_by) VALUES (?, ?, ?, NULL)'
      ).run(existing.id, oldStatus, status);
    }
  } else {
    db.prepare(
      `INSERT INTO attendance (staff_id, date, shift, status, source, timestamp)
       VALUES (?, ?, ?, ?, 'bot', datetime('now'))`
    ).run(staff.id, date, shift, status);
  }

  db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
    chatId,
    `attendance_${status}`,
    JSON.stringify({ staff_id: staff.id, date, shift })
  );

  const label = status === 'present' ? 'PRESENT ✅' : 'ABSENT ❌';
  if (bot) {
    await bot.answerCallbackQuery(query.id, { text: `Marked ${status.toUpperCase()}` });
    await bot.sendMessage(
      chatId,
      `Thank you, ${staff.name}! Your attendance for ${date} (${shift} shift) is saved as *${label}*.`,
      { parse_mode: 'Markdown' }
    );
  }
  return true;
}

/**
 * Check unanswered prompts:
 * - >= 30 min: send 1 reminder
 * - >= 60 min: mark as 'no_response'
 */
async function checkAttendanceReminders(bot, nowMsOverride) {
  const db = getDb();
  const nowMs = nowMsOverride || Date.now();
  const { date: today } = getIstDateTime();

  const prompts = db.prepare(`
    SELECT chat_id, data FROM bot_log
    WHERE action = 'attendance_prompt_sent'
      AND json_extract(data, '$.date') = ?
  `).all(today);

  let remindersSent = 0;
  let markedNoResponse = 0;

  for (const p of prompts) {
    let payload;
    try { payload = JSON.parse(p.data); } catch { continue; }
    const { staff_id, date, shift, sent_at } = payload;
    if (!staff_id || !date || !shift || !sent_at) continue;

    // Check if staff already answered
    const answered = db.prepare(
      'SELECT id FROM attendance WHERE staff_id = ? AND date = ? AND shift = ?'
    ).get(staff_id, date, shift);
    if (answered) continue;

    const elapsedMin = (nowMs - sent_at) / 60000;
    const staff = db.prepare('SELECT id, name, telegram_chat_id FROM staff WHERE id = ? AND is_active = 1').get(staff_id);
    if (!staff) continue;

    if (elapsedMin >= 60) {
      // Mark as no_response
      db.prepare(`
        INSERT OR IGNORE INTO attendance (staff_id, date, shift, status, source, timestamp)
        VALUES (?, ?, ?, 'no_response', 'bot', datetime('now'))
      `).run(staff_id, date, shift);
      db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
        String(p.chat_id),
        'attendance_no_response',
        JSON.stringify({ staff_id, date, shift })
      );
      markedNoResponse++;
    } else if (elapsedMin >= 30) {
      const reminded = db.prepare(`
        SELECT id FROM bot_log
        WHERE chat_id = ? AND action = 'attendance_reminder_sent'
          AND json_extract(data, '$.date') = ? AND json_extract(data, '$.shift') = ?
      `).get(String(p.chat_id), date, shift);

      if (!reminded) {
        if (bot) {
          await bot.sendMessage(
            p.chat_id,
            `⏰ Reminder ${staff.name}: Please confirm your attendance for today's ${shift} shift.`,
            { reply_markup: attendanceKeyboard(date, shift) }
          ).catch(() => {});
        }
        db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
          String(p.chat_id),
          'attendance_reminder_sent',
          JSON.stringify({ staff_id, date, shift })
        );
        remindersSent++;
      }
    }
  }

  return { remindersSent, markedNoResponse };
}

function register(bot) {
  bot.on('callback_query', async (query) => {
    try {
      await handleCallback(bot, query);
    } catch (err) {
      console.error('[Bot/Attendance] callback error:', err);
    }
  });
}

module.exports = {
  register,
  sendAttendancePrompts,
  handleCallback,
  checkAttendanceReminders,
  getIstDateTime,
};
