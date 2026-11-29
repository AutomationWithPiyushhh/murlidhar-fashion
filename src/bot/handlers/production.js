'use strict';
const { getDb } = require('../../db/init');
const { getIstDateTime } = require('./attendance');

function getOperatorUserId(db, staff) {
  const user = db.prepare('SELECT id FROM users WHERE LOWER(name) = LOWER(?) AND is_active = 1').get(staff.name);
  if (user) return user.id;
  const fallback = db.prepare("SELECT id FROM users WHERE role = 'operator' AND is_active = 1 ORDER BY id LIMIT 1").get();
  return fallback ? fallback.id : 1;
}

function getOwnerAndSupervisorChats(db) {
  const fromUsers = db.prepare(
    "SELECT telegram_chat_id FROM users WHERE role IN ('owner','supervisor') AND telegram_chat_id IS NOT NULL"
  ).all().map(r => String(r.telegram_chat_id));
  const fromStaff = db.prepare(
    "SELECT telegram_chat_id FROM staff WHERE role IN ('owner','supervisor') AND telegram_chat_id IS NOT NULL AND is_active = 1"
  ).all().map(r => String(r.telegram_chat_id));
  return [...new Set([...fromUsers, ...fromStaff])];
}

function getState(db, chatId) {
  const row = db.prepare('SELECT state, data FROM bot_states WHERE chat_id = ?').get(String(chatId));
  if (!row) return null;
  let data = {};
  try { data = JSON.parse(row.data || '{}'); } catch { data = {}; }
  return { state: row.state, data };
}

function setState(db, chatId, state, data = {}) {
  db.prepare(`
    INSERT INTO bot_states (chat_id, state, data, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(chat_id) DO UPDATE SET state = excluded.state, data = excluded.data, updated_at = datetime('now')
  `).run(String(chatId), state, JSON.stringify(data));
}

function clearState(db, chatId) {
  db.prepare('DELETE FROM bot_states WHERE chat_id = ?').run(String(chatId));
}

function operatorMenuKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '▶️ Shift Start', callback_data: 'menu:shift_start' },
        { text: '⏹️ Shift End',   callback_data: 'menu:shift_end' },
      ],
      [
        { text: '🔄 Design Changed', callback_data: 'menu:design_change' },
        { text: '✅ Order Complete', callback_data: 'menu:order_complete' },
      ],
      [
        { text: '🚨 Machine Problem', callback_data: 'menu:issue' },
        { text: '📦 Stock Low',       callback_data: 'menu:stock_low' },
      ],
      [
        { text: '🏖️ Request Leave', callback_data: 'menu:leave' },
      ],
    ],
  };
}

async function startShiftStartFlow(bot, chatId, db) {
  const machines = db.prepare('SELECT id, name, heads FROM machines WHERE is_active = 1 ORDER BY name').all();
  const buttons = machines.map(m => [{ text: `${m.name} (${m.heads}H)`, callback_data: `prod:start_machine:${m.id}` }]);
  setState(db, chatId, 'prod_start_machine', {});
  await bot.sendMessage(chatId, '🏭 *Shift Start*\nWhich machine are you on?', {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: buttons },
  });
}

async function startShiftEndFlow(bot, chatId, db, staff) {
  const st = getState(db, chatId);
  if (st && st.data && st.data.active_shift) {
    const active = st.data.active_shift;
    setState(db, chatId, 'prod_end_counter', { active_shift: active });
    await bot.sendMessage(
      chatId,
      `⏹️ *Shift End — ${active.machine_name}*\nDesign: ${active.design_name}\nStart Counter: ${active.start_counter}\n\nPlease enter the *end stitch counter* reading:`,
      { parse_mode: 'Markdown' }
    );
    return;
  }

  // No active shift state saved: let operator pick machine & enter both or pick order
  const machines = db.prepare('SELECT id, name FROM machines WHERE is_active = 1 ORDER BY name').all();
  const buttons = machines.map(m => [{ text: m.name, callback_data: `prod:end_machine:${m.id}` }]);
  setState(db, chatId, 'prod_end_machine', {});
  await bot.sendMessage(chatId, '⏹️ *Shift End*\nSelect the machine:', {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: buttons },
  });
}

async function startDesignChangeFlow(bot, chatId, db) {
  const st = getState(db, chatId);
  if (!st || !st.data || !st.data.active_shift) {
    await bot.sendMessage(chatId, '⚠️ No active shift found. Please tap *Shift Start* first.', {
      parse_mode: 'Markdown',
      reply_markup: operatorMenuKeyboard(),
    });
    return;
  }
  const orders = db.prepare(`
    SELECT o.id, d.name AS design_name, p.name AS party_name
    FROM orders o
    JOIN designs d ON d.id = o.design_id
    JOIN parties p ON p.id = o.party_id
    WHERE o.status IN ('received','in_production')
    ORDER BY o.id DESC LIMIT 10
  `).all();

  if (!orders.length) {
    await bot.sendMessage(chatId, 'No active orders found.', { reply_markup: operatorMenuKeyboard() });
    return;
  }

  const buttons = orders.map(o => [{ text: `#${o.id} - ${o.design_name}`, callback_data: `prod:change_order:${o.id}` }]);
  setState(db, chatId, 'prod_change_order', { active_shift: st.data.active_shift });
  await bot.sendMessage(chatId, '🔄 *Design Changed*\nPick the new design/order:', {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: buttons },
  });
}

async function startOrderCompleteFlow(bot, chatId, db) {
  const orders = db.prepare(`
    SELECT o.id, d.name AS design_name
    FROM orders o JOIN designs d ON d.id = o.design_id
    WHERE o.status IN ('received','in_production')
    ORDER BY o.id DESC LIMIT 10
  `).all();

  if (!orders.length) {
    await bot.sendMessage(chatId, 'No active orders to complete.', { reply_markup: operatorMenuKeyboard() });
    return;
  }

  const buttons = orders.map(o => [{ text: `✅ #${o.id} - ${o.design_name}`, callback_data: `prod:complete_order:${o.id}` }]);
  await bot.sendMessage(chatId, '✅ *Order Complete*\nSelect the completed order:', {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: buttons },
  });
}

async function handleCallback(bot, query, staff) {
  const data = query.data || '';
  const chatId = String(query.message.chat.id);
  const db = getDb();
  const role = String(staff.role || '').toLowerCase();

  const isProdAction = ['menu:shift_start', 'menu:shift_end', 'menu:design_change', 'menu:order_complete'].includes(data)
    || data.startsWith('prod:');
  if (!isProdAction) return false;

  // Server-side role guard: only operators can run production actions
  if (role !== 'operator') {
    await bot.answerCallbackQuery(query.id, { text: 'This action is not available for your role.' });
    await bot.sendMessage(chatId, '❌ This action is not available for your role.');
    return true;
  }

  if (data === 'menu:shift_start') {
    await bot.answerCallbackQuery(query.id);
    await startShiftStartFlow(bot, chatId, db);
    return true;
  }
  if (data === 'menu:shift_end') {
    await bot.answerCallbackQuery(query.id);
    await startShiftEndFlow(bot, chatId, db, staff);
    return true;
  }
  if (data === 'menu:design_change') {
    await bot.answerCallbackQuery(query.id);
    await startDesignChangeFlow(bot, chatId, db);
    return true;
  }
  if (data === 'menu:order_complete') {
    await bot.answerCallbackQuery(query.id);
    await startOrderCompleteFlow(bot, chatId, db);
    return true;
  }

  if (data.startsWith('prod:start_machine:')) {
    const machineId = parseInt(data.split(':')[2], 10);
    const machine = db.prepare('SELECT id, name FROM machines WHERE id = ?').get(machineId);
    if (!machine) return true;
    await bot.answerCallbackQuery(query.id);

    const orders = db.prepare(`
      SELECT o.id, d.name AS design_name
      FROM orders o JOIN designs d ON d.id = o.design_id
      WHERE o.status IN ('received','in_production')
      ORDER BY o.id DESC LIMIT 10
    `).all();
    if (!orders.length) {
      clearState(db, chatId);
      await bot.sendMessage(chatId, '⚠️ No active orders available. Ask supervisor/admin to create an order.', {
        reply_markup: operatorMenuKeyboard(),
      });
      return true;
    }

    const buttons = orders.map(o => [{ text: `#${o.id} - ${o.design_name}`, callback_data: `prod:start_order:${o.id}` }]);
    setState(db, chatId, 'prod_start_order', { machine_id: machine.id, machine_name: machine.name });
    await bot.sendMessage(chatId, `Machine: *${machine.name}*\nSelect the design / order running:`, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: buttons },
    });
    return true;
  }

  if (data.startsWith('prod:start_order:')) {
    const orderId = parseInt(data.split(':')[2], 10);
    const st = getState(db, chatId);
    const order = db.prepare('SELECT o.id, d.name AS design_name FROM orders o JOIN designs d ON d.id = o.design_id WHERE o.id = ?').get(orderId);
    if (!order || !st) return true;
    await bot.answerCallbackQuery(query.id);

    setState(db, chatId, 'prod_start_counter', {
      ...st.data,
      order_id: order.id,
      design_name: order.design_name,
    });
    await bot.sendMessage(chatId, `Order *#${order.id} (${order.design_name})*\nEnter the *start stitch counter* reading:`, {
      parse_mode: 'Markdown',
    });
    return true;
  }

  if (data.startsWith('prod:end_machine:')) {
    const machineId = parseInt(data.split(':')[2], 10);
    const machine = db.prepare('SELECT id, name FROM machines WHERE id = ?').get(machineId);
    if (!machine) return true;
    await bot.answerCallbackQuery(query.id);

    const orders = db.prepare(`
      SELECT o.id, d.name AS design_name
      FROM orders o JOIN designs d ON d.id = o.design_id
      WHERE o.status IN ('received','in_production')
      ORDER BY o.id DESC LIMIT 10
    `).all();
    const buttons = orders.map(o => [{ text: `#${o.id} - ${o.design_name}`, callback_data: `prod:end_order:${o.id}` }]);
    setState(db, chatId, 'prod_end_order', { machine_id: machine.id, machine_name: machine.name });
    await bot.sendMessage(chatId, `Machine: *${machine.name}*\nSelect the order:`, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: buttons },
    });
    return true;
  }

  if (data.startsWith('prod:end_order:')) {
    const orderId = parseInt(data.split(':')[2], 10);
    const st = getState(db, chatId);
    const order = db.prepare('SELECT o.id, d.name AS design_name FROM orders o JOIN designs d ON d.id = o.design_id WHERE o.id = ?').get(orderId);
    if (!order || !st) return true;
    await bot.answerCallbackQuery(query.id);

    setState(db, chatId, 'prod_end_both_start', {
      ...st.data,
      order_id: order.id,
      design_name: order.design_name,
    });
    await bot.sendMessage(chatId, 'Enter the *start stitch counter* reading:', { parse_mode: 'Markdown' });
    return true;
  }

  if (data.startsWith('prod:change_order:')) {
    const newOrderId = parseInt(data.split(':')[2], 10);
    const st = getState(db, chatId);
    const newOrder = db.prepare('SELECT o.id, d.name AS design_name FROM orders o JOIN designs d ON d.id = o.design_id WHERE o.id = ?').get(newOrderId);
    if (!newOrder || !st || !st.data.active_shift) return true;
    await bot.answerCallbackQuery(query.id);

    setState(db, chatId, 'prod_change_counter', {
      active_shift: st.data.active_shift,
      new_order_id: newOrder.id,
      new_design_name: newOrder.design_name,
    });
    await bot.sendMessage(
      chatId,
      `Switching from *${st.data.active_shift.design_name}* to *${newOrder.design_name}*.\nEnter the *current stitch counter* reading at the changeover:`,
      { parse_mode: 'Markdown' }
    );
    return true;
  }

  if (data.startsWith('prod:complete_order:')) {
    const orderId = parseInt(data.split(':')[2], 10);
    const order = db.prepare('SELECT o.id, d.name AS design_name FROM orders o JOIN designs d ON d.id = o.design_id WHERE o.id = ?').get(orderId);
    if (!order) return true;
    await bot.answerCallbackQuery(query.id);

    db.prepare("UPDATE orders SET status = 'completed' WHERE id = ?").run(orderId);
    db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
      chatId, 'order_completed', JSON.stringify({ order_id: orderId, by: staff.name })
    );

    await bot.sendMessage(chatId, `✅ Order *#${orderId} (${order.design_name})* marked as COMPLETED! Owner notified.`, {
      parse_mode: 'Markdown',
      reply_markup: operatorMenuKeyboard(),
    });

    // Notify owner & supervisors immediately
    const recipients = getOwnerAndSupervisorChats(db);
    for (const rChat of recipients) {
      if (rChat !== chatId) {
        await bot.sendMessage(
          rChat,
          `🎉 *Order Completed!*\nOrder #${orderId} — ${order.design_name}\nMarked complete by: ${staff.name}`,
          { parse_mode: 'Markdown' }
        ).catch(() => {});
      }
    }
    return true;
  }

  return false;
}

async function handleText(bot, msg, staff) {
  const chatId = String(msg.chat.id);
  const text = (msg.text || '').trim();
  const db = getDb();
  const st = getState(db, chatId);
  if (!st || !st.state.startsWith('prod_')) return false;

  const num = parseInt(text, 10);
  if (Number.isNaN(num) || num < 0) {
    await bot.sendMessage(chatId, '⚠️ Please enter a valid non-negative number for the stitch counter.');
    return true;
  }

  const { date } = getIstDateTime();
  const operatorUserId = getOperatorUserId(db, staff);

  if (st.state === 'prod_start_counter') {
    const activeShift = {
      machine_id: st.data.machine_id,
      machine_name: st.data.machine_name,
      order_id: st.data.order_id,
      design_name: st.data.design_name,
      start_counter: num,
      shift: staff.shift,
      date,
    };
    setState(db, chatId, 'prod_active', { active_shift: activeShift });
    db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
      chatId, 'shift_started', JSON.stringify(activeShift)
    );
    await bot.sendMessage(
      chatId,
      `✅ Shift started on *${activeShift.machine_name}*!\nOrder: #${activeShift.order_id} (${activeShift.design_name})\nStart Counter: *${num.toLocaleString()}*\n\nTap *Shift End* or *Design Changed* when ready.`,
      { parse_mode: 'Markdown', reply_markup: operatorMenuKeyboard() }
    );
    return true;
  }

  if (st.state === 'prod_end_both_start') {
    setState(db, chatId, 'prod_end_counter', {
      active_shift: {
        machine_id: st.data.machine_id,
        machine_name: st.data.machine_name,
        order_id: st.data.order_id,
        design_name: st.data.design_name,
        start_counter: num,
        shift: staff.shift,
        date,
      },
    });
    await bot.sendMessage(chatId, `Start Counter: *${num.toLocaleString()}*\nNow enter the *end stitch counter* reading:`, {
      parse_mode: 'Markdown',
    });
    return true;
  }

  if (st.state === 'prod_end_counter') {
    const active = st.data.active_shift;
    if (num < active.start_counter) {
      await bot.sendMessage(
        chatId,
        `❌ End counter (${num.toLocaleString()}) cannot be less than start counter (${active.start_counter.toLocaleString()}). Please enter the end counter again:`
      );
      return true;
    }

    db.prepare(
      `INSERT INTO production_entries (order_id, machine_id, operator_id, shift, date, start_counter, end_counter)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(active.order_id, active.machine_id, operatorUserId, active.shift || staff.shift, active.date || date, active.start_counter, num);
    db.prepare("UPDATE orders SET status = 'in_production' WHERE id = ? AND status = 'received'").run(active.order_id);

    const stitches = num - active.start_counter;
    db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
      chatId, 'shift_ended', JSON.stringify({ ...active, end_counter: num, stitches })
    );
    clearState(db, chatId);

    await bot.sendMessage(
      chatId,
      `✅ Shift production saved!\nMachine: *${active.machine_name}*\nDesign: ${active.design_name}\nStitches: *${stitches.toLocaleString()}*`,
      { parse_mode: 'Markdown', reply_markup: operatorMenuKeyboard() }
    );
    return true;
  }

  if (st.state === 'prod_change_counter') {
    const active = st.data.active_shift;
    if (num < active.start_counter) {
      await bot.sendMessage(
        chatId,
        `❌ Counter (${num.toLocaleString()}) cannot be less than start counter (${active.start_counter.toLocaleString()}). Please enter again:`
      );
      return true;
    }

    // Save split entry for old order
    db.prepare(
      `INSERT INTO production_entries (order_id, machine_id, operator_id, shift, date, start_counter, end_counter)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(active.order_id, active.machine_id, operatorUserId, active.shift || staff.shift, active.date || date, active.start_counter, num);

    const oldStitches = num - active.start_counter;
    const nextShift = {
      machine_id: active.machine_id,
      machine_name: active.machine_name,
      order_id: st.data.new_order_id,
      design_name: st.data.new_design_name,
      start_counter: num,
      shift: active.shift || staff.shift,
      date: active.date || date,
    };
    setState(db, chatId, 'prod_active', { active_shift: nextShift });
    db.prepare("UPDATE orders SET status = 'in_production' WHERE id = ? AND status = 'received'").run(nextShift.order_id);
    db.prepare('INSERT INTO bot_log (chat_id, action, data) VALUES (?, ?, ?)').run(
      chatId, 'design_changed', JSON.stringify({ old_order: active.order_id, old_stitches: oldStitches, new_order: nextShift.order_id, counter: num })
    );

    await bot.sendMessage(
      chatId,
      `✅ Saved *${oldStitches.toLocaleString()}* stitches for ${active.design_name}.\nNow running *${nextShift.design_name}* from counter *${num.toLocaleString()}*.`,
      { parse_mode: 'Markdown', reply_markup: operatorMenuKeyboard() }
    );
    return true;
  }

  return false;
}

function register() {
  // Handled via central router in bot/index.js
}

module.exports = {
  register,
  operatorMenuKeyboard,
  handleCallback,
  handleText,
};
