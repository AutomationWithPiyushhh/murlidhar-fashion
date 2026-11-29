'use strict';

require('dotenv').config();
const bcrypt = require('bcryptjs');
const { getDb, initDb } = require('./init');

function seed() {
  initDb();
  const db = getDb();

  // Check if core masters already seeded
  const existingOwner = db.prepare("SELECT id FROM users WHERE username = 'owner'").get();
  if (!existingOwner) {
    console.log('[Seed] Seeding core masters...');
    const passwordHash = bcrypt.hashSync('factory123', 10);

    const insertUser = db.prepare(`
      INSERT INTO users (name, role, username, password_hash)
      VALUES (@name, @role, @username, @password_hash)
    `);
    const users = [
      { name: 'Owner',   role: 'owner',      username: 'owner', password_hash: passwordHash },
      { name: 'Raju',    role: 'operator',   username: 'op1',   password_hash: passwordHash },
      { name: 'Suresh',  role: 'operator',   username: 'op2',   password_hash: passwordHash },
      { name: 'Prakash', role: 'operator',   username: 'op3',   password_hash: passwordHash },
      { name: 'Deepak',  role: 'operator',   username: 'op4',   password_hash: passwordHash },
      { name: 'Mahesh',  role: 'supervisor', username: 'sup1',  password_hash: passwordHash },
    ];
    db.transaction(() => users.forEach(u => insertUser.run(u)))();

    const insertMachine = db.prepare(`
      INSERT INTO machines (name, heads, has_sequin, is_active)
      VALUES (@name, @heads, @has_sequin, 1)
    `);
    const machines = [
      { name: 'M1', heads: 18, has_sequin: 1 },
      { name: 'M2', heads: 18, has_sequin: 1 },
      { name: 'M3', heads: 15, has_sequin: 1 },
      { name: 'M4', heads: 15, has_sequin: 0 },
    ];
    db.transaction(() => machines.forEach(m => insertMachine.run(m)))();

    db.prepare(`
      INSERT INTO parties (name, gstin, address, payment_terms_days, is_active)
      VALUES (?, ?, ?, ?, 1)
    `).run('Textile Exports Pvt Ltd', '24AABCT1234F1Z5', 'Ring Road, Surat, Gujarat', 65);

    const insertDesign = db.prepare(`
      INSERT INTO designs (name, stitch_count, default_rate, has_sequin, approval_status, approval_date)
      VALUES (@name, @stitch_count, @default_rate, @has_sequin, @approval_status, @approval_date)
    `);
    const today = new Date().toISOString().slice(0, 10);
    const designs = [
      { name: 'Flower Border', stitch_count: 5000, default_rate: 0.60, has_sequin: 1, approval_status: 'approved', approval_date: today },
      { name: 'Peacock',       stitch_count: 8000, default_rate: 0.65, has_sequin: 1, approval_status: 'approved', approval_date: today },
      { name: 'Geometric',     stitch_count: 3500, default_rate: 0.50, has_sequin: 0, approval_status: 'pending',  approval_date: null },
    ];
    db.transaction(() => designs.forEach(d => insertDesign.run(d)))();

    const insertStaff = db.prepare(`
      INSERT INTO staff (name, role, shift, salary, is_active)
      VALUES (@name, @role, @shift, @salary, 1)
    `);
    const staffList = [
      { name: 'Raju',    role: 'operator',       shift: 'day',   salary: 14000 },
      { name: 'Suresh',  role: 'operator',       shift: 'day',   salary: 14000 },
      { name: 'Prakash', role: 'operator',       shift: 'night', salary: 15000 },
      { name: 'Deepak',  role: 'operator',       shift: 'night', salary: 15000 },
      { name: 'Mahesh',  role: 'supervisor',     shift: 'day',   salary: 22000 },
      { name: 'Kiran',   role: 'thread_cutting', shift: 'day',   salary: 10500 },
    ];
    db.transaction(() => staffList.forEach(s => insertStaff.run(s)))();

    const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (@key, @value)');
    const settings = [
      { key: 'gst_rate',                       value: '5' },
      { key: 'default_payment_days',           value: '65' },
      { key: 'factory_name',                   value: 'Murlidhar Fashion' },
      { key: 'factory_address',                value: 'Pandesara GIDC, Surat, Gujarat' },
      { key: 'factory_gstin',                  value: '24AABFM9999K1Z2' },
      { key: 'hsn_code',                       value: '9988' },
      { key: 'attendance_day_time',            value: '09:00' },
      { key: 'attendance_night_time',          value: '21:00' },
      { key: 'sample_approval_reminder_hours', value: '48' },
    ];
    db.transaction(() => settings.forEach(s => insertSetting.run(s)))();
  }

  // Seed demo operational data if no orders exist yet
  const existingOrders = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c;
  if (existingOrders === 0) {
    console.log('[Seed] Seeding demo orders, production, billing, attendance & expenses...');
    const dStr = (offsetDays) => new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
    const today = dStr(0);
    const yesterday = dStr(-1);

    const party = db.prepare('SELECT id FROM parties ORDER BY id LIMIT 1').get();
    const designs = db.prepare('SELECT id, name FROM designs ORDER BY id').all();
    const machines = db.prepare('SELECT id, name FROM machines ORDER BY id').all();
    const opRaju = db.prepare("SELECT id FROM users WHERE username = 'op1'").get();
    const opSuresh = db.prepare("SELECT id FROM users WHERE username = 'op2'").get();
    const opPrakash = db.prepare("SELECT id FROM users WHERE username = 'op3'").get();
    const opDeepak = db.prepare("SELECT id FROM users WHERE username = 'op4'").get();

    // 1. Orders (5 orders across all lifecycle states)
    const insOrder = db.prepare(`
      INSERT INTO orders (party_id, design_id, quantity_pieces, than_received, rate_per_1000, thread_charge, due_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const o1 = insOrder.run(party.id, designs[0].id, 96, 4, 0.60, 450, dStr(-70), 'billed').lastInsertRowid;      // Overdue invoice
    const o2 = insOrder.run(party.id, designs[1].id, 96, 4, 0.65, 600, dStr(10), 'in_production').lastInsertRowid; // Active
    const o3 = insOrder.run(party.id, designs[0].id, 120, 5, 0.60, 500, dStr(15), 'in_production').lastInsertRowid; // Active
    const o4 = insOrder.run(party.id, designs[2].id, 96, 4, 0.50, 300, dStr(-80), 'paid').lastInsertRowid;        // Paid
    const o5 = insOrder.run(party.id, designs[1].id, 80, 3, 0.65, 400, dStr(20), 'completed').lastInsertRowid;     // Completed ready to bill

    // 2. Production entries (night shift yesterday + day shift today)
    const insProd = db.prepare(`
      INSERT INTO production_entries (order_id, machine_id, operator_id, shift, date, start_counter, end_counter, sequin_used, stopped, stop_reason, quality_note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    // Night shift (shows on Owner Morning Dashboard)
    insProd.run(o2, machines[0].id, opPrakash.id, 'night', yesterday, 120000, 385000, 1, 0, null, 'Running smooth');
    insProd.run(o2, machines[1].id, opPrakash.id, 'night', yesterday, 95000,  345000, 1, 0, null, null);
    insProd.run(o3, machines[2].id, opDeepak.id,  'night', yesterday, 50000,  260000, 1, 0, null, null);
    insProd.run(o3, machines[3].id, opDeepak.id,  'night', yesterday, 40000,  135000, 0, 1, 'Voltage fluctuation in main panel', 'Checked by electrician');
    // Day shift today
    insProd.run(o2, machines[0].id, opRaju.id,    'day',   today,     385000, 565000, 1, 0, null, null);
    insProd.run(o3, machines[2].id, opSuresh.id,  'day',   today,     260000, 410000, 1, 0, null, null);
    // Older completed orders
    insProd.run(o1, machines[0].id, opRaju.id,    'day',   dStr(-75), 10000,  490000, 1, 0, null, null);
    insProd.run(o4, machines[1].id, opSuresh.id,  'day',   dStr(-85), 10000,  346000, 0, 0, null, null);
    insProd.run(o5, machines[1].id, opRaju.id,    'day',   dStr(-2),  10000,  650000, 1, 0, null, null);

    // 3. Issues (1 open night issue on M4, 1 resolved)
    const insIssue = db.prepare(`
      INSERT INTO issues (machine_id, operator_id, shift, date, issue_type, note, resolved)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insIssue.run(machines[3].id, opDeepak.id,  'night', yesterday, 'Power cut', 'Voltage drop tripped M4 at 2:30 AM', 0);
    insIssue.run(machines[1].id, opSuresh.id,  'day',   dStr(-2),  'Machine breakdown', 'Main belt tightened', 1);

    // 4. Challans & Invoices (1 overdue, 1 paid, 1 upcoming)
    const insChallan = db.prepare(`
      INSERT INTO challans (order_id, challan_number, challan_date, than_count, pieces_count)
      VALUES (?, ?, ?, ?, ?)
    `);
    const ch1 = insChallan.run(o1, 'CH-2026-0001', dStr(-72), 4, 96).lastInsertRowid;
    const ch2 = insChallan.run(o4, 'CH-2026-0002', dStr(-82), 4, 96).lastInsertRowid;

    const insInv = db.prepare(`
      INSERT INTO invoices (order_id, challan_id, invoice_number, invoice_date, total_stitches, stitch_amount, thread_charge, subtotal, gst_amount, total_amount, due_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    // Overdue invoice: 480000 * 0.60/1000 = 288 + 450 thread = 738 + 5% GST (36.90) = 774.90 (or larger realistic qty)
    const inv1 = insInv.run(o1, ch1, 'INV-2026-0001', dStr(-72), 4800000, 2880, 450, 3330, 166.50, 3496.50, dStr(-7)).lastInsertRowid;
    const inv2 = insInv.run(o4, ch2, 'INV-2026-0002', dStr(-82), 3360000, 1680, 300, 1980, 99.00, 2079.00, dStr(-17)).lastInsertRowid;
    const inv3 = insInv.run(o5, null, 'INV-2026-0003', dStr(-1), 6400000, 4160, 400, 4560, 228.00, 4788.00, dStr(64)).lastInsertRowid;

    // 5. Payments (inv2 fully paid, inv1 partial payment leaving balance overdue)
    db.prepare('INSERT INTO payments (invoice_id, amount, payment_date, notes) VALUES (?, ?, ?, ?)').run(inv2, 2079.00, dStr(-20), 'NEFT settled');
    db.prepare('INSERT INTO payments (invoice_id, amount, payment_date, notes) VALUES (?, ?, ?, ?)').run(inv1, 1500.00, dStr(-15), 'Part payment received');

    // 6. Attendance for today
    const staffRows = db.prepare("SELECT id, name, shift FROM staff WHERE LOWER(role) != 'owner'").all();
    const insAtt = db.prepare(`
      INSERT OR IGNORE INTO attendance (staff_id, date, shift, status, source, timestamp)
      VALUES (?, ?, ?, ?, 'bot', datetime('now'))
    `);
    staffRows.forEach((s, idx) => {
      const status = idx === 3 ? 'absent' : (idx === 5 ? 'no_response' : 'present');
      insAtt.run(s.id, today, s.shift, status);
    });

    // 7. Expenses (cash purchases)
    const insExp = db.prepare('INSERT INTO expenses (item, supplier, amount, expense_date, notes) VALUES (?, ?, ?, ?, ?)');
    insExp.run('Needles', 'Surat Embroidery Needs', 850, dStr(-3), 'Organ DBxK5 #11');
    insExp.run('Bobbin',  'Jay Ambe Traders',       600, dStr(-2), 'Pre-wound white bobbins');
    insExp.run('Backing', 'Patel Paper & Backing',  1800, dStr(-1), '2 rolls 40 GSM');
    insExp.run('Oil',     'Surat Hardware',         450, today,    'Machine white oil 5L');

    // 8. Leave request (1 pending)
    const deepakStaff = db.prepare("SELECT id FROM staff WHERE name = 'Deepak'").get();
    if (deepakStaff) {
      db.prepare('INSERT INTO leave_requests (staff_id, dates, note, status) VALUES (?, ?, ?, ?)')
        .run(deepakStaff.id, dStr(2), 'Family wedding', 'pending');
    }
  }

  console.log('[Seed] Done! Database ready with demo data.');
}

if (require.main === module) {
  seed();
}

module.exports = { seed };
