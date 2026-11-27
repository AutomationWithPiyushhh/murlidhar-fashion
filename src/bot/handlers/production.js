'use strict';
// Telegram bot - production handler
const { getDb } = require('../../db/init');

function register(bot) {
  // /production command - start production entry flow
  bot.onText(/^\/production$/, async (msg) => {
    const chatId = String(msg.chat.id);
    const db = getDb();
    const staff = db.prepare('SELECT * FROM staff WHERE telegram_chat_id = ? AND is_active = 1').get(chatId);
    if (!staff) return bot.sendMessage(chatId, '❌ Not linked. Contact supervisor.');

    const machines = db.prepare('SELECT id, name FROM machines WHERE is_active = 1').all();
    const machineList = machines.map(m => `${m.id}. ${m.name}`).join('\n');

    // Set bot state
    db.prepare(`INSERT OR REPLACE INTO bot_states (chat_id, state, data, updated_at)
      VALUES (?, 'await_machine', '{}', datetime('now'))`).run(chatId);

    return bot.sendMessage(chatId,
      `📊 *New Production Entry*\n\nSelect machine:\n${machineList}\n\nReply with machine number.`,
      { parse_mode: 'Markdown' }
    );
  });
}

module.exports = { register };
