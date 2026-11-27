'use strict';
const TelegramBot = require('node-telegram-bot-api');
const cron = require('node-cron');
const { getDb } = require('../db/init');
const attendanceHandler = require('./handlers/attendance');

let bot = null;
let cronJobs = [];

function getSetting(key, fallback) {
  try {
    const db = getDb();
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row && row.value ? row.value : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Link a Telegram chatId using a one-time link_code.
 * Enforces 1 Telegram account = 1 staff member.
 */
function linkStaffByCode(chatId, rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return { ok: false, message: 'Please enter a valid link code.' };

  const db = getDb();
  const alreadyLinked = db.prepare('SELECT id, name FROM staff WHERE telegram_chat_id = ?').get(String(chatId));
  if (alreadyLinked) {
    return { ok: false, message: `This Telegram account is already linked to ${alreadyLinked.name}.` };
  }

  const staff = db.prepare('SELECT * FROM staff WHERE UPPER(link_code) = ? AND is_active = 1').get(code);
  if (!staff) {
    return { ok: false, message: '❌ Invalid or expired link code. Ask admin for a new code.' };
  }
  if (staff.telegram_chat_id) {
    return { ok: false, message: '❌ This staff member is already linked to another Telegram account.' };
  }

  db.prepare('UPDATE staff SET telegram_chat_id = ?, link_code = NULL WHERE id = ?').run(String(chatId), staff.id);
  db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
    String(chatId),
    'staff_linked',
    JSON.stringify({ staff_id: staff.id, name: staff.name })
  );
  return { ok: true, staff, message: `✅ Linked! Welcome, *${staff.name}* (${staff.shift} shift).` };
}

function startSchedulers(botInstance) {
  // Stop any existing jobs
  cronJobs.forEach(j => j.stop());
  cronJobs = [];

  // Every minute: check if current Asia/Kolkata HH:MM matches day or night shift time
  const promptJob = cron.schedule('* * * * *', async () => {
    try {
      const { date, time } = attendanceHandler.getIstDateTime();
      const dayTime = getSetting('attendance_day_time', '09:00');
      const nightTime = getSetting('attendance_night_time', '21:00');

      if (time === dayTime) {
        await attendanceHandler.sendAttendancePrompts(botInstance, 'day', date);
      }
      if (time === nightTime) {
        await attendanceHandler.sendAttendancePrompts(botInstance, 'night', date);
      }
    } catch (err) {
      console.error('[Bot/Cron] promptJob error:', err.message);
    }
  });

  // Every 5 minutes: check 30-min reminders and 60-min no_response
  const reminderJob = cron.schedule('*/5 * * * *', async () => {
    try {
      await attendanceHandler.checkAttendanceReminders(botInstance);
    } catch (err) {
      console.error('[Bot/Cron] reminderJob error:', err.message);
    }
  });

  cronJobs.push(promptJob, reminderJob);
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

    if (isProd && process.env.BASE_URL) {
      const webhookUrl = `${process.env.BASE_URL.replace(/\/$/, '')}/api/bot/webhook`;
      bot.setWebHook(webhookUrl).catch(err => console.error('[Bot] setWebHook error:', err.message));
    }

    // Register Step 1 attendance handler
    attendanceHandler.register(bot);

    // /start command
    bot.onText(/^\/start$/, async (msg) => {
      const chatId = String(msg.chat.id);
      const db = getDb();
      const staff = db.prepare('SELECT name, shift FROM staff WHERE telegram_chat_id = ? AND is_active = 1').get(chatId);
      if (staff) {
        return bot.sendMessage(chatId, `👋 Welcome back, *${staff.name}* (${staff.shift} shift)!`, { parse_mode: 'Markdown' });
      }
      return bot.sendMessage(
        chatId,
        '👋 Welcome to *Murlidhar Fashion* Factory Bot!\n\nPlease enter your one-time link code from the Admin screen (or send `/link CODE`).',
        { parse_mode: 'Markdown' }
      );
    });

    // /link CODE command
    bot.onText(/^\/link\s+(\S+)$/i, async (msg, match) => {
      const chatId = String(msg.chat.id);
      const res = linkStaffByCode(chatId, match[1]);
      return bot.sendMessage(chatId, res.message, { parse_mode: 'Markdown' });
    });

    // Plain text: either a link code from an unlinked user, or ignore unlinked users
    bot.on('message', async (msg) => {
      if (!msg.text || msg.text.startsWith('/')) return;
      const chatId = String(msg.chat.id);
      const db = getDb();
      const staff = db.prepare('SELECT id FROM staff WHERE telegram_chat_id = ? AND is_active = 1').get(chatId);

      if (!staff) {
        // Allow linking if they typed their MF... code directly
        const trimmed = msg.text.trim();
        if (/^MF[A-Z0-9]{4,10}$/i.test(trimmed)) {
          const res = linkStaffByCode(chatId, trimmed);
          return bot.sendMessage(chatId, res.message, { parse_mode: 'Markdown' });
        }
        // Safety: ignore messages from unlinked Telegram users
        return;
      }
    });

    bot.on('polling_error', (error) => console.error('[Bot] Polling error:', error.message));
    bot.on('error', (error) => console.error('[Bot] Error:', error.message));

    startSchedulers(bot);
    console.log('[Bot] Telegram attendance bot started in', isProd ? 'webhook' : 'polling', 'mode.');
    return bot;
  } catch (err) {
    console.error('[Bot] Failed to start Telegram bot:', err.message);
    return null;
  }
}

function getBot() {
  return bot;
}

module.exports = { startBot, getBot, linkStaffByCode };
