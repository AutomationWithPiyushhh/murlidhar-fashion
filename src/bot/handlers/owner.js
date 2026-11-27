'use strict';
// Telegram bot - owner commands
const { getDb } = require('../../db/init');

function register(bot, ownerChatIds) {
  // /summary command - daily summary (owner only)
  bot.onText(/^\/summary$/, async (msg) => {
    const chatId = String(msg.chat.id);
    if (!ownerChatIds.includes(chatId)) {
      return bot.sendMessage(chatId, '❌ Owner-only command.');
    }
    try {
      const db = getDb();
      const today = new Date().toISOString().slice(0, 10);
      const stitches = db.prepare(
        'SELECT COALESCE(SUM(stitches), 0) AS total FROM production_entries WHERE date = ?'
      ).get(today);
      const present = db.prepare(
        "SELECT COUNT(*) AS c FROM attendance WHERE date = ? AND status = 'present'"
      ).get(today);
      const issues = db.prepare('SELECT COUNT(*) AS c FROM issues WHERE resolved = 0').get();

      const text = [
        `📊 *Daily Summary - ${today}*`,
        ``,
        `🧵 Stitches today: ${stitches.total.toLocaleString()}`,
        `✅ Staff present: ${present.c}`,
        `🔧 Open issues: ${issues.c}`,
      ].join('\n');

      return bot.sendMessage(chatId, text, { parse_mode: 'Markdown' });
    } catch (err) {
      return bot.sendMessage(chatId, '❌ Error generating summary.');
    }
  });
}

module.exports = { register };
