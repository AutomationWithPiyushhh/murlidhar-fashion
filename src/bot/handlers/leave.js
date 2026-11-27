'use strict';
// Telegram bot - leave request handler
const { getDb } = require('../../db/init');

function register(bot) {
  bot.onText(/^\/leave (.+)$/, async (msg, match) => {
    const chatId = String(msg.chat.id);
    const db = getDb();
    const staff = db.prepare('SELECT * FROM staff WHERE telegram_chat_id = ? AND is_active = 1').get(chatId);
    if (!staff) return bot.sendMessage(chatId, '❌ Not linked. Contact supervisor.');

    const note = match[1];
    db.prepare(
      "INSERT INTO leave_requests (staff_id, dates, note, status) VALUES (?, ?, ?, 'pending')"
    ).run(staff.id, new Date().toISOString().slice(0, 10), note);

    db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
      chatId, 'leave_request', JSON.stringify({ note })
    );

    return bot.sendMessage(chatId, `📋 Leave request submitted:\n"${note}"\n\nYou'll be notified when reviewed.`);
  });
}

module.exports = { register };
