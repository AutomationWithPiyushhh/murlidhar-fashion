'use strict';
const { getDb } = require('../../db/init');
const { getIstDateTime } = require('./attendance');

function isOwner(db, chatId) {
  const id = String(chatId);
  const s = db.prepare("SELECT id FROM staff WHERE telegram_chat_id = ? AND LOWER(role) = 'owner' AND is_active = 1").get(id);
  if (s) return true;
  const u = db.prepare("SELECT id FROM users WHERE telegram_chat_id = ? AND LOWER(role) = 'owner' AND is_active = 1").get(id);
  return Boolean(u);
}

function getOwnerChatIds(db) {
  const fromUsers = db.prepare(
    "SELECT telegram_chat_id FROM users WHERE LOWER(role) = 'owner' AND telegram_chat_id IS NOT NULL AND is_active = 1"
  ).all().map(r => String(r.telegram_chat_id));
  const fromStaff = db.prepare(
    "SELECT telegram_chat_id FROM staff WHERE LOWER(role) = 'owner' AND telegram_chat_id IS NOT NULL AND is_active = 1"
  ).all().map(r => String(r.telegram_chat_id));
  return [...new Set([...fromUsers, ...fromStaff])];
}

function ownerMenuKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "📊 Today's Production", callback_data: 'owner:today' },
        { text: '🏭 Machine Status',    callback_data: 'owner:machines' },
      ],
      [
        { text: '💳 Pending Payments',   callback_data: 'owner:pending' },
        { text: '👥 Attendance',         callback_data: 'owner:attendance' },
      ],
    ],
  };
}

function supervisorMenuKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "📊 Today's Production", callback_data: 'owner:today' },
        { text: '🏭 Machine Status',    callback_data: 'owner:machines' },
      ],
      [
        { text: '👥 Attendance',         callback_data: 'owner:attendance' },
        { text: '🚨 Machine Problem',    callback_data: 'menu:issue' },
      ],
      [
        { text: '🏖️ Request Leave',      callback_data: 'menu:leave' },
      ],
    ],
  };
}

function buildTodayText(db, date) {
  const rows = db.prepare(`
    SELECT m.name AS machine_name,
           COALESCE(SUM(pe.stitches), 0) AS stitches
    FROM machines m
    LEFT JOIN production_entries pe ON pe.machine_id = m.id AND pe.date = ?
    WHERE m.is_active = 1
    GROUP BY m.id
    ORDER BY m.name
  `).all(date);

  const total = rows.reduce((s, r) => s + r.stitches, 0);
  const lines = rows.map(r => `• *${r.machine_name}*: ${r.stitches.toLocaleString()} stitches`);
  return `📊 *Today's Production (${date})*\n\n${lines.join('\n')}\n\n*Total:* ${total.toLocaleString()} stitches`;
}

function buildMachinesText(db, date) {
  const machines = db.prepare('SELECT id, name, heads FROM machines WHERE is_active = 1 ORDER BY name').all();
  const lines = machines.map(m => {
    const openIss = db.prepare('SELECT issue_type FROM issues WHERE machine_id = ? AND resolved = 0 LIMIT 1').get(m.id);
    const latest = db.prepare(
      'SELECT stopped, stop_reason FROM production_entries WHERE machine_id = ? AND date = ? ORDER BY created_at DESC LIMIT 1'
    ).get(m.id, date);
    let status = '🟡 Idle';
    if (openIss || (latest && latest.stopped)) status = `🔴 Stopped (${openIss?.issue_type || latest?.stop_reason || 'issue'})`;
    else if (latest) status = '🟢 Running';
    return `• *${m.name}* (${m.heads}H): ${status}`;
  });
  return `🏭 *Machine Status (${date})*\n\n${lines.join('\n')}`;
}

function buildPendingText(db, today) {
  const rows = db.prepare(`
    SELECT i.invoice_number, i.due_date, i.total_amount, p.name AS party_name,
           COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.invoice_id = i.id), 0) AS paid
    FROM invoices i
    JOIN orders o ON o.id = i.order_id
    JOIN parties p ON p.id = o.party_id
    ORDER BY i.due_date ASC
  `).all()
    .map(r => ({ ...r, balance: Number((r.total_amount - r.paid).toFixed(2)) }))
    .filter(r => r.balance > 0.01);

  if (!rows.length) return '💳 *Pending Payments*\n\nAll invoices are paid! 🎉';
  const lines = rows.map(r => {
    const tag = r.due_date < today ? ' 🔴 OVERDUE' : '';
    return `• *${r.invoice_number}* (${r.party_name}): ₹${r.balance.toLocaleString()} — Due ${r.due_date}${tag}`;
  });
  return `💳 *Pending Payments*\n\n${lines.join('\n')}`;
}

function buildAttendanceText(db, date) {
  const rows = db.prepare(`
    SELECT s.name, COALESCE(ro.shift, s.shift) AS shift, COALESCE(a.status, 'unmarked') AS status
    FROM staff s
    LEFT JOIN roster_overrides ro ON ro.staff_id = s.id AND ro.date = ?
    LEFT JOIN attendance a ON a.staff_id = s.id AND a.date = ? AND a.shift = COALESCE(ro.shift, s.shift)
    WHERE s.is_active = 1 AND LOWER(s.role) != 'owner'
    ORDER BY shift, s.name
  `).all(date, date);

  const lines = rows.map(r => {
    const icon = r.status === 'present' ? '✅' : (r.status === 'absent' ? '❌' : '⏳');
    return `${icon} ${r.name} (${r.shift}): ${r.status}`;
  });
  return `👥 *Attendance (${date})*\n\n${lines.join('\n')}`;
}

async function sendShiftSummary(bot, shift, dateOverride) {
  const db = getDb();
  const date = dateOverride || getIstDateTime().date;
  const ownerChats = getOwnerChatIds(db);
  if (!ownerChats.length) return 0;

  const machineRows = db.prepare(`
    SELECT m.name AS machine_name, COALESCE(SUM(pe.stitches), 0) AS stitches
    FROM machines m
    LEFT JOIN production_entries pe ON pe.machine_id = m.id AND pe.date = ? AND pe.shift = ?
    WHERE m.is_active = 1
    GROUP BY m.id ORDER BY m.name
  `).all(date, shift);

  const present = db.prepare("SELECT COUNT(*) AS c FROM attendance WHERE date = ? AND shift = ? AND status = 'present'").get(date, shift).c;
  const absent = db.prepare("SELECT COUNT(*) AS c FROM attendance WHERE date = ? AND shift = ? AND status = 'absent'").get(date, shift).c;
  const issues = db.prepare('SELECT COUNT(*) AS c FROM issues WHERE date = ? AND shift = ?').get(date, shift).c;
  const completed = db.prepare("SELECT COUNT(*) AS c FROM orders WHERE status = 'completed'").get().c;

  const text = [
    `📋 *${shift.toUpperCase()} Shift Summary — ${date}*`,
    '',
    ...machineRows.map(m => `• ${m.machine_name}: ${m.stitches.toLocaleString()} stitches`),
    '',
    `👥 Present: ${present} | Absent: ${absent}`,
    `🚨 Issues: ${issues}`,
    `✅ Completed Orders: ${completed}`,
  ].join('\n');

  for (const chatId of ownerChats) {
    if (bot) await bot.sendMessage(chatId, text, { parse_mode: 'Markdown' }).catch(() => {});
  }
  return ownerChats.length;
}

async function checkSampleApprovalReminders(bot) {
  const db = getDb();
  const setting = db.prepare("SELECT value FROM settings WHERE key = 'sample_approval_reminder_hours'").get();
  const hours = parseInt(setting?.value || '48', 10) || 48;

  const pending = db.prepare(`
    SELECT id, name, created_at FROM designs
    WHERE approval_status = 'pending'
      AND datetime(created_at, '+' || ? || ' hours') <= datetime('now')
  `).all(hours);

  if (!pending.length) return 0;

  const supChats = db.prepare(
    "SELECT telegram_chat_id FROM staff WHERE role = 'supervisor' AND telegram_chat_id IS NOT NULL AND is_active = 1"
  ).all().map(r => String(r.telegram_chat_id));

  if (!supChats.length) return 0;
  const names = pending.map(d => `• ${d.name}`).join('\n');
  const text = `⏰ *Sample Approval Reminder*\nThese designs are still awaiting party WhatsApp approval:\n${names}`;

  for (const chatId of supChats) {
    if (bot) await bot.sendMessage(chatId, text, { parse_mode: 'Markdown' }).catch(() => {});
  }
  return pending.length;
}

const COMMAND_BUILDERS = {
  today:      (db, date) => buildTodayText(db, date),
  machines:   (db, date) => buildMachinesText(db, date),
  pending:    (db, date) => buildPendingText(db, date),
  attendance: (db, date) => buildAttendanceText(db, date),
};

async function handleCommand(bot, chatId, cmdName) {
  const db = getDb();
  const linked = db.prepare('SELECT id, role FROM staff WHERE telegram_chat_id = ? AND is_active = 1').get(String(chatId));
  if (!isOwner(db, chatId)) {
    if (!linked) return false; // Ignore unlinked users
    await bot.sendMessage(chatId, '❌ This command is not available for your role.');
    return true;
  }
  const builder = COMMAND_BUILDERS[cmdName];
  if (!builder) return false;
  const { date } = getIstDateTime();
  db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
    String(chatId), `owner_cmd_${cmdName}`, JSON.stringify({ date })
  );
  await bot.sendMessage(chatId, builder(db, date), {
    parse_mode: 'Markdown',
    reply_markup: ownerMenuKeyboard(),
  });
  return true;
}

async function handleCallback(bot, query) {
  const data = query.data || '';
  if (!data.startsWith('owner:')) return false;
  const cmdName = data.slice('owner:'.length);
  const chatId = String(query.message.chat.id);
  const db = getDb();
  const staff = db.prepare('SELECT id, role FROM staff WHERE telegram_chat_id = ? AND is_active = 1').get(chatId);
  const role = String(staff?.role || '').toLowerCase();

  // Supervisor can view today, machines, attendance (not pending payments)
  const supervisorAllowed = ['today', 'machines', 'attendance'];
  const allowed = isOwner(db, chatId) || (role === 'supervisor' && supervisorAllowed.includes(cmdName));

  if (!allowed) {
    await bot.answerCallbackQuery(query.id, { text: 'This action is not available for your role.' });
    await bot.sendMessage(chatId, '❌ This action is not available for your role.');
    return true;
  }

  await bot.answerCallbackQuery(query.id);
  const builder = COMMAND_BUILDERS[cmdName];
  if (!builder) return true;
  const { date } = getIstDateTime();
  const keyboard = isOwner(db, chatId) ? ownerMenuKeyboard() : supervisorMenuKeyboard();
  await bot.sendMessage(chatId, builder(db, date), {
    parse_mode: 'Markdown',
    reply_markup: keyboard,
  });
  return true;
}

function register(bot) {
  for (const cmdName of Object.keys(COMMAND_BUILDERS)) {
    const regex = new RegExp(`^\\/${cmdName}(?:@\\w+)?(?:\\s|$)`, 'i');
    bot.onText(regex, async (msg) => {
      try {
        await handleCommand(bot, msg.chat.id, cmdName);
      } catch (err) {
        console.error(`[Bot/Owner] /${cmdName} error:`, err.message);
      }
    });
  }
}

module.exports = {
  register,
  isOwner,
  ownerMenuKeyboard,
  supervisorMenuKeyboard,
  handleCommand,
  handleCallback,
  sendShiftSummary,
  checkSampleApprovalReminders,
  buildTodayText,
  buildMachinesText,
  buildPendingText,
  buildAttendanceText,
};
