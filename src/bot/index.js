'use strict';
const TelegramBot = require('node-telegram-bot-api');
const cron = require('node-cron');
const { getDb } = require('../db/init');
const attendanceHandler = require('./handlers/attendance');
const productionHandler = require('./handlers/production');
const issuesHandler = require('./handlers/issues');
const ownerHandler = require('./handlers/owner');
const leaveHandler = require('./handlers/leave');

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
  return { ok: true, staff, message: `✅ Linked! Welcome, *${staff.name}* (${staff.role}, ${staff.shift} shift).` };
}

function getMenuForStaff(staff) {
  const role = String(staff.role || '').toLowerCase();
  if (role === 'owner') {
    return {
      text: `👋 Welcome, *${staff.name}* (Owner)!\n\nOwner commands:\n/today — Today's production\n/machines — Machine status\n/pending — Pending & overdue payments\n/attendance — Today's attendance\n\nOr tap a button below:`,
      reply_markup: ownerHandler.ownerMenuKeyboard(),
    };
  }
  if (role === 'supervisor') {
    return {
      text: `👋 Welcome, *${staff.name}* (Supervisor, ${staff.shift} shift)!\nChoose an action below:`,
      reply_markup: ownerHandler.supervisorMenuKeyboard(),
    };
  }
  if (role === 'operator') {
    return {
      text: `👋 Welcome, *${staff.name}* (${staff.shift} shift)!\nChoose an action below:`,
      reply_markup: productionHandler.operatorMenuKeyboard(),
    };
  }
  return {
    text: `👋 Welcome, *${staff.name}* (${staff.role}, ${staff.shift} shift)!\nChoose an action below:`,
    reply_markup: { inline_keyboard: [[{ text: '🏖️ Request Leave', callback_data: 'menu:leave' }]] },
  };
}

function startSchedulers(botInstance) {
  cronJobs.forEach(j => j.stop());
  cronJobs = [];

  const minuteJob = cron.schedule('* * * * *', async () => {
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
      if (time === '21:05') {
        await ownerHandler.sendShiftSummary(botInstance, 'day', date);
      }
      if (time === '09:05') {
        await ownerHandler.sendShiftSummary(botInstance, 'night', date);
      }
    } catch (err) {
      console.error('[Bot/Cron] minuteJob error:', err.message);
    }
  });

  const reminderJob = cron.schedule('*/5 * * * *', async () => {
    try {
      await attendanceHandler.checkAttendanceReminders(botInstance);
    } catch (err) {
      console.error('[Bot/Cron] reminderJob error:', err.message);
    }
  });

  const approvalJob = cron.schedule('0 * * * *', async () => {
    try {
      await ownerHandler.checkSampleApprovalReminders(botInstance);
    } catch (err) {
      console.error('[Bot/Cron] approvalJob error:', err.message);
    }
  });

  cronJobs.push(minuteJob, reminderJob, approvalJob);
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

    // Owner commands (/today, /machines, /pending, /attendance)
    ownerHandler.register(bot);

    // /start and /menu commands
    bot.onText(/^\/(start|menu)(?:@\w+)?(?:\s|$)/i, async (msg) => {
      const chatId = String(msg.chat.id);
      const db = getDb();
      const staff = db.prepare('SELECT * FROM staff WHERE telegram_chat_id = ? AND is_active = 1').get(chatId);
      if (!staff) {
        return bot.sendMessage(
          chatId,
          '👋 Welcome to *Murlidhar Fashion* Factory Bot!\n\nPlease enter your one-time link code from the Admin screen (or send `/link CODE`).',
          { parse_mode: 'Markdown' }
        );
      }
      const menu = getMenuForStaff(staff);
      return bot.sendMessage(chatId, menu.text, {
        parse_mode: 'Markdown',
        reply_markup: menu.reply_markup,
      });
    });

    // /link CODE command
    bot.onText(/^\/link\s+(\S+)$/i, async (msg, match) => {
      const chatId = String(msg.chat.id);
      const res = linkStaffByCode(chatId, match[1]);
      if (!res.ok) return bot.sendMessage(chatId, res.message, { parse_mode: 'Markdown' });
      const menu = getMenuForStaff(res.staff);
      return bot.sendMessage(chatId, `${res.message}\n\n${menu.text}`, {
        parse_mode: 'Markdown',
        reply_markup: menu.reply_markup,
      });
    });

    // Central callback_query router
    bot.on('callback_query', async (query) => {
      try {
        const chatId = String(query.message.chat.id);
        const db = getDb();
        const staff = db.prepare('SELECT * FROM staff WHERE telegram_chat_id = ? AND is_active = 1').get(chatId);
        if (!staff) {
          await bot.answerCallbackQuery(query.id, { text: 'Not linked.' });
          return;
        }

        if (await attendanceHandler.handleCallback(bot, query)) return;
        if (await ownerHandler.handleCallback(bot, query)) return;
        if (await productionHandler.handleCallback(bot, query, staff)) return;
        if (await issuesHandler.handleCallback(bot, query, staff)) return;
        if (await leaveHandler.handleCallback(bot, query, staff)) return;
      } catch (err) {
        console.error('[Bot] callback error:', err);
      }
    });

    // Central message router (text, unknown commands, & photos)
    bot.on('message', async (msg) => {
      const chatId = String(msg.chat.id);
      const text = (msg.text || '').trim();
      const db = getDb();
      const staff = db.prepare('SELECT * FROM staff WHERE telegram_chat_id = ? AND is_active = 1').get(chatId);

      if (!staff) {
        if (/^MF[A-Z0-9]{4,10}$/i.test(text)) {
          const res = linkStaffByCode(chatId, text);
          if (!res.ok) return bot.sendMessage(chatId, res.message, { parse_mode: 'Markdown' });
          const menu = getMenuForStaff(res.staff);
          return bot.sendMessage(chatId, `${res.message}\n\n${menu.text}`, {
            parse_mode: 'Markdown',
            reply_markup: menu.reply_markup,
          });
        }
        return; // Ignore unlinked users
      }

      // Skip already-handled slash commands
      if (/^\/(start|menu|link|today|machines|pending|attendance)(?:@\w+)?(?:\s|$)/i.test(text)) {
        return;
      }

      // Any other slash command -> visible reply
      if (text.startsWith('/')) {
        return bot.sendMessage(chatId, '❌ This command is not available for your role.');
      }

      try {
        if (await issuesHandler.handleMessage(bot, msg, staff)) return;
        if (await productionHandler.handleText(bot, msg, staff)) return;
        if (await leaveHandler.handleText(bot, msg, staff)) return;

        const menu = getMenuForStaff(staff);
        await bot.sendMessage(
          chatId,
          'Please tap a button below:',
          { reply_markup: menu.reply_markup }
        );
      } catch (err) {
        console.error('[Bot] message error:', err);
      }
    });

    bot.on('polling_error', (error) => console.error('[Bot] Polling error:', error.message));
    bot.on('error', (error) => console.error('[Bot] Error:', error.message));

    startSchedulers(bot);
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

module.exports = { startBot, getBot, linkStaffByCode, getMenuForStaff };
