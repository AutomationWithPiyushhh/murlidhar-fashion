'use strict';

require('dotenv').config();
const bcrypt = require('bcryptjs');
const { getDb, initDb } = require('./init');

function seed() {
  initDb();
  const db = getDb();

  // Check if already seeded
  const existingOwner = db.prepare("SELECT id FROM users WHERE username = 'owner'").get();
  if (existingOwner) {
    console.log('[Seed] Database already seeded. Skipping.');
    return;
  }

  console.log('[Seed] Seeding database...');

  const passwordHash = bcrypt.hashSync('factory123', 10);

  // --- USERS ---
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

  const seedUsers = db.transaction(() => {
    for (const user of users) {
      insertUser.run(user);
    }
  });
  seedUsers();
  console.log('[Seed] Users seeded.');

  // --- MACHINES ---
  const insertMachine = db.prepare(`
    INSERT INTO machines (name, heads, has_sequin, is_active)
    VALUES (@name, @heads, @has_sequin, 1)
  `);

  const machines = [
    { name: 'M1', heads: 18, has_sequin: 0 },
    { name: 'M2', heads: 18, has_sequin: 0 },
    { name: 'M3', heads: 15, has_sequin: 0 },
    { name: 'M4', heads: 15, has_sequin: 0 },
  ];

  const seedMachines = db.transaction(() => {
    for (const m of machines) {
      insertMachine.run(m);
    }
  });
  seedMachines();
  console.log('[Seed] Machines seeded.');

  // --- PARTIES ---
  const insertParty = db.prepare(`
    INSERT INTO parties (name, gstin, address, payment_terms_days, is_active)
    VALUES (@name, @gstin, @address, @payment_terms_days, 1)
  `);

  insertParty.run({
    name: 'Textile Exports Pvt Ltd',
    gstin: '24AABCT1234F1Z5',
    address: 'Surat, Gujarat',
    payment_terms_days: 65,
  });
  console.log('[Seed] Parties seeded.');

  // --- DESIGNS ---
  const insertDesign = db.prepare(`
    INSERT INTO designs (name, stitch_count, default_rate, has_sequin, approval_status)
    VALUES (@name, @stitch_count, @default_rate, @has_sequin, 'approved')
  `);

  const designs = [
    { name: 'Flower Border', stitch_count: 5000, default_rate: 0.60, has_sequin: 0 },
    { name: 'Peacock',       stitch_count: 8000, default_rate: 0.65, has_sequin: 0 },
    { name: 'Geometric',     stitch_count: 3500, default_rate: 0.50, has_sequin: 0 },
  ];

  const seedDesigns = db.transaction(() => {
    for (const d of designs) {
      insertDesign.run(d);
    }
  });
  seedDesigns();
  console.log('[Seed] Designs seeded.');

  // --- STAFF (linked to operators) ---
  const insertStaff = db.prepare(`
    INSERT INTO staff (name, role, shift, salary, is_active)
    VALUES (@name, @role, @shift, @salary, 1)
  `);

  const staffList = [
    { name: 'Raju',    role: 'operator',   shift: 'day',   salary: 12000 },
    { name: 'Suresh',  role: 'operator',   shift: 'day',   salary: 12000 },
    { name: 'Prakash', role: 'operator',   shift: 'night', salary: 13000 },
    { name: 'Deepak',  role: 'operator',   shift: 'night', salary: 13000 },
    { name: 'Mahesh',  role: 'supervisor', shift: 'day',   salary: 18000 },
  ];

  const seedStaff = db.transaction(() => {
    for (const s of staffList) {
      insertStaff.run(s);
    }
  });
  seedStaff();
  console.log('[Seed] Staff seeded.');

  // --- SETTINGS ---
  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO settings (key, value) VALUES (@key, @value)
  `);

  const settings = [
    { key: 'gst_rate',            value: '5' },
    { key: 'default_payment_days', value: '65' },
    { key: 'factory_name',         value: 'Murlidhar Fashion' },
    { key: 'factory_address',      value: 'Surat, Gujarat' },
    { key: 'factory_gstin',        value: '' },
    { key: 'hsn_code',             value: '9988' },
    { key: 'attendance_day_time',  value: '09:00' },
    { key: 'attendance_night_time', value: '21:00' },
    { key: 'sample_approval_reminder_hours', value: '48' },
  ];

  const seedSettings = db.transaction(() => {
    for (const s of settings) {
      insertSetting.run(s);
    }
  });
  seedSettings();
  console.log('[Seed] Settings seeded.');

  console.log('[Seed] Done! All seed data inserted.');
  console.log('[Seed] Default password for all users: factory123');
}

if (require.main === module) {
  seed();
}

module.exports = { seed };
