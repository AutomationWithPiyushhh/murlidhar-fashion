'use strict';
const TelegramBot = require('node-telegram-bot-api');
const { getDb } = require('../db/init');

const attendanceHandler = require('./handlers/attendance');
const productionHandler  = require('./handlers/production');
const issuesHandler      = require('./handlers/issues');
const ownerHandler       = require('./handlers/owner');
const leaveHandler       = require('./handlers/leave');

let bot = null;

function getOwnerChatIds() {
  try {
    const db = getDb();
    const owners = db.prepare(
      "SELECT telegram_chat_id FROM users WHERE role = 'owner' AND telegram_chat_id IS NOT NULL"
    ).all();
    return owners.map(o => String(o.telegram_chat_id));
  } catch {
    return [];
  }
}

function startBot() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || token === 'your_bot_token_here') {
    console.log('[Bot] No Telegram token configured. Bot will not start.');
    return null;
  }

  try {
    const isProd = process.env.NODE_ENV === 'production';
    const options = isProd ? {} : { polling: { interval: 1000, autoStart: true } };

    bot = new TelegramBot(token, options);

    // Register all handlers
    attendanceHandler.register(bot);
    productionHandler.register(bot);
    issuesHandler.register(bot);
    ownerHandler.register(bot, getOwnerChatIds());
    leaveHandler.register(bot);

    // /start command
    bot.onText(/^\/start$/, async (msg) => {
      const chatId = String(msg.chat.id);
      const db = getDb();
      const staff = db.prepare('SELECT name FROM staff WHERE telegram_chat_id = ?').get(chatId);
      const name = staff ? staff.name : msg.from.first_name;
      return bot.sendMessage(chatId,
        `👋 Welcome to *Murlidhar Fashion* factory bot, ${name}!\n\n` +
        `Available commands:\n` +
        `/present - Mark attendance present\n` +
        `/absent - Mark attendance absent\n` +
        `/production - Log production entry\n` +
        `/issue <text> - Report an issue\n` +
        `/leave <reason> - Request leave\n` +
        `/summary - Daily summary (owner only)\n`,
        { parse_mode: 'Markdown' }
      );
    });

    // /link command to link Telegram chat with staff record
    bot.onText(/^\/link (\w+)$/, async (msg, match) => {
      const chatId = String(msg.chat.id);
      const linkCode = match[1];
      try {
        const db = getDb();
        const staff = db.prepare('SELECT * FROM staff WHERE link_code = ?').get(linkCode);
        if (!staff) return bot.sendMessage(chatId, '❌ Invalid link code. Contact supervisor.');
        db.prepare('UPDATE staff SET telegram_chat_id = ? WHERE id = ?').run(chatId, staff.id);
        db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
          chatId, 'linked', JSON.stringify({ staff_id: staff.id, name: staff.name })
        );
        return bot.sendMessage(chatId, `✅ Linked! Welcome, *${staff.name}*! You can now use all commands.`, { parse_mode: 'Markdown' });
      } catch (err) {
        return bot.sendMessage(chatId, '❌ Error linking. Please try again.');
      }
    });

    // Global error handling
    bot.on('polling_error', (error) => {
      console.error('[Bot] Polling error:', error.message);
    });

    bot.on('error', (error) => {
      console.error('[Bot] Error:', error.message);
    });

    console.log('[Bot] Telegram bot started in', isProd ? 'webhook' : 'polling', 'mode.');
    return bot;
  } catch (err) {
    console.error('[Bot] Failed to start Telegram bot:', err.message);
    return null;
  }
}

function getBot() {
  return bot;
}

module.exports = { startBot, getBot };
