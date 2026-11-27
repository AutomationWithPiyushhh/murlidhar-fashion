'use strict';
// Telegram bot - attendance handler
const { getDb } = require('../../db/init');

function register(bot) {
  // Handle "present" or "✅" message from operators
  bot.onText(/^(present|✅|haaji|haan|yes)$/i, async (msg) => {
    const chatId = String(msg.chat.id);
    try {
      const db = getDb();
      const staff = db.prepare('SELECT * FROM staff WHERE telegram_chat_id = ? AND is_active = 1').get(chatId);
      if (!staff) {
        return bot.sendMessage(chatId, '❌ Your Telegram is not linked. Contact supervisor.');
      }
      const today = new Date().toISOString().slice(0, 10);
      const existing = db.prepare(
        'SELECT id FROM attendance WHERE staff_id = ? AND date = ? AND shift = ?'
      ).get(staff.id, today, staff.shift);

      if (existing) {
        db.prepare('UPDATE attendance SET status = ?, source = ?, timestamp = datetime("now") WHERE id = ?')
          .run('present', 'bot', existing.id);
      } else {
        db.prepare(
          `INSERT INTO attendance (staff_id, date, shift, status, source, timestamp)
           VALUES (?, ?, ?, 'present', 'bot', datetime('now'))`
        ).run(staff.id, today, staff.shift);
      }

      db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
        chatId, 'attendance_present', JSON.stringify({ date: today, shift: staff.shift })
      );

      return bot.sendMessage(chatId, `✅ Attendance marked PRESENT for ${today} (${staff.shift} shift). Thank you, ${staff.name}!`);
    } catch (err) {
      console.error('[Bot/Attendance] error:', err);
      return bot.sendMessage(chatId, '❌ Error marking attendance. Please try again.');
    }
  });

  // Handle "absent" message
  bot.onText(/^(absent|nahi|no|❌)$/i, async (msg) => {
    const chatId = String(msg.chat.id);
    try {
      const db = getDb();
      const staff = db.prepare('SELECT * FROM staff WHERE telegram_chat_id = ? AND is_active = 1').get(chatId);
      if (!staff) return bot.sendMessage(chatId, '❌ Not linked. Contact supervisor.');
      const today = new Date().toISOString().slice(0, 10);
      const existing = db.prepare(
        'SELECT id FROM attendance WHERE staff_id = ? AND date = ? AND shift = ?'
      ).get(staff.id, today, staff.shift);
      if (existing) {
        db.prepare('UPDATE attendance SET status = ?, source = ?, timestamp = datetime("now") WHERE id = ?')
          .run('absent', 'bot', existing.id);
      } else {
        db.prepare(
          `INSERT INTO attendance (staff_id, date, shift, status, source, timestamp)
           VALUES (?, ?, ?, 'absent', 'bot', datetime('now'))`
        ).run(staff.id, today, staff.shift);
      }
      return bot.sendMessage(chatId, `📝 Attendance marked ABSENT for ${today}. Take care, ${staff.name}!`);
    } catch (err) {
      return bot.sendMessage(chatId, '❌ Error. Please try again.');
    }
  });
}

module.exports = { register };
