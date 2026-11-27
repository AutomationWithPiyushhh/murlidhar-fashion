'use strict';
// Telegram bot - issues handler
const { getDb } = require('../../db/init');

function register(bot) {
  bot.onText(/^\/issue (.+)$/, async (msg, match) => {
    const chatId = String(msg.chat.id);
    const db = getDb();
    const staff = db.prepare('SELECT * FROM staff WHERE telegram_chat_id = ? AND is_active = 1').get(chatId);
    if (!staff) return bot.sendMessage(chatId, '❌ Not linked. Contact supervisor.');

    const note = match[1];
    const today = new Date().toISOString().slice(0, 10);
    // Find user linked to this staff via name
    const user = db.prepare('SELECT id FROM users WHERE name = ? AND role = ?').get(staff.name, 'operator');

    db.prepare(
      `INSERT INTO issues (machine_id, operator_id, shift, date, issue_type, note)
       VALUES (1, ?, ?, ?, 'general', ?)`
    ).run(user ? user.id : 1, staff.shift, today, note);

    db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
      chatId, 'issue_reported', JSON.stringify({ note, date: today })
    );

    return bot.sendMessage(chatId, `🔧 Issue reported: "${note}"\nSupervisor has been notified.`);
  });
}

module.exports = { register };
