'use strict';

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DB_PATH = process.env.DATA_DIR
  ? path.join(process.env.DATA_DIR, 'factory.db')
  : path.join(__dirname, '../../factory.db');

if (process.env.DATA_DIR && !fs.existsSync(process.env.DATA_DIR)) {
  fs.mkdirSync(process.env.DATA_DIR, { recursive: true });
}

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

function initDb() {
  const database = getDb();

  database.exec(`
    -- Users table
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('owner','admin','supervisor','operator')),
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      telegram_chat_id TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Machines table
    CREATE TABLE IF NOT EXISTS machines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      heads INTEGER NOT NULL,
      has_sequin INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    -- Designs table
    CREATE TABLE IF NOT EXISTS designs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      stitch_count INTEGER NOT NULL,
      default_rate REAL NOT NULL,
      has_sequin INTEGER NOT NULL DEFAULT 0,
      image_path TEXT,
      approval_status TEXT NOT NULL DEFAULT 'pending' CHECK(approval_status IN ('pending','approved')),
      approval_date TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Parties (clients) table
    CREATE TABLE IF NOT EXISTS parties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      gstin TEXT,
      address TEXT,
      payment_terms_days INTEGER NOT NULL DEFAULT 65,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Orders table
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      party_id INTEGER NOT NULL REFERENCES parties(id),
      design_id INTEGER NOT NULL REFERENCES designs(id),
      quantity_pieces INTEGER NOT NULL,
      than_received INTEGER NOT NULL DEFAULT 0,
      rate_per_1000 REAL NOT NULL,
      thread_charge REAL NOT NULL DEFAULT 0,
      due_date TEXT,
      status TEXT NOT NULL DEFAULT 'received' CHECK(status IN ('received','in_production','completed','billed','paid')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Production entries table
    CREATE TABLE IF NOT EXISTS production_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id),
      machine_id INTEGER NOT NULL REFERENCES machines(id),
      operator_id INTEGER NOT NULL REFERENCES users(id),
      shift TEXT NOT NULL CHECK(shift IN ('day','night')),
      date TEXT NOT NULL,
      start_counter INTEGER NOT NULL,
      end_counter INTEGER NOT NULL,
      stitches INTEGER GENERATED ALWAYS AS (end_counter - start_counter) STORED,
      sequin_used INTEGER NOT NULL DEFAULT 0,
      stopped INTEGER NOT NULL DEFAULT 0,
      stop_reason TEXT,
      quality_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Issues table
    CREATE TABLE IF NOT EXISTS issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      machine_id INTEGER NOT NULL REFERENCES machines(id),
      operator_id INTEGER NOT NULL REFERENCES users(id),
      shift TEXT NOT NULL CHECK(shift IN ('day','night')),
      date TEXT NOT NULL,
      issue_type TEXT NOT NULL,
      note TEXT,
      photo_path TEXT,
      resolved INTEGER NOT NULL DEFAULT 0,
      resolved_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Challans table
    CREATE TABLE IF NOT EXISTS challans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id),
      challan_number TEXT NOT NULL UNIQUE,
      challan_date TEXT NOT NULL,
      than_count INTEGER NOT NULL DEFAULT 0,
      pieces_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Invoices table
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id),
      challan_id INTEGER REFERENCES challans(id),
      invoice_number TEXT NOT NULL UNIQUE,
      invoice_date TEXT NOT NULL,
      total_stitches INTEGER NOT NULL,
      stitch_amount REAL NOT NULL,
      thread_charge REAL NOT NULL DEFAULT 0,
      subtotal REAL NOT NULL,
      gst_amount REAL NOT NULL,
      total_amount REAL NOT NULL,
      due_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Payments table
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id),
      amount REAL NOT NULL,
      payment_date TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Staff table
    CREATE TABLE IF NOT EXISTS staff (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      shift TEXT NOT NULL CHECK(shift IN ('day','night')),
      salary REAL NOT NULL DEFAULT 0,
      telegram_chat_id TEXT,
      link_code TEXT UNIQUE,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Attendance table
    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_id INTEGER NOT NULL REFERENCES staff(id),
      date TEXT NOT NULL,
      shift TEXT NOT NULL CHECK(shift IN ('day','night')),
      status TEXT NOT NULL CHECK(status IN ('present','absent','no_response')),
      source TEXT NOT NULL DEFAULT 'manual' CHECK(source IN ('bot','manual')),
      timestamp TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(staff_id, date, shift)
    );

    -- Attendance log table
    CREATE TABLE IF NOT EXISTS attendance_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      attendance_id INTEGER NOT NULL REFERENCES attendance(id),
      old_status TEXT,
      new_status TEXT NOT NULL,
      changed_by INTEGER REFERENCES users(id),
      changed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Expenses table
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item TEXT NOT NULL,
      supplier TEXT,
      amount REAL NOT NULL,
      expense_date TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Bot log table
    CREATE TABLE IF NOT EXISTS bot_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id TEXT NOT NULL,
      action TEXT NOT NULL,
      data TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Settings table
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      value TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Bot states table
    CREATE TABLE IF NOT EXISTS bot_states (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id TEXT NOT NULL UNIQUE,
      state TEXT NOT NULL,
      data TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Roster overrides table
    CREATE TABLE IF NOT EXISTS roster_overrides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_id INTEGER NOT NULL REFERENCES staff(id),
      date TEXT NOT NULL,
      shift TEXT NOT NULL CHECK(shift IN ('day','night')),
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(staff_id, date)
    );

    -- Leave requests table
    CREATE TABLE IF NOT EXISTS leave_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_id INTEGER NOT NULL REFERENCES staff(id),
      dates TEXT NOT NULL,
      note TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
      reviewed_by INTEGER REFERENCES users(id),
      review_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Indexes for performance
    CREATE INDEX IF NOT EXISTS idx_orders_party ON orders(party_id);
    CREATE INDEX IF NOT EXISTS idx_orders_design ON orders(design_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_production_order ON production_entries(order_id);
    CREATE INDEX IF NOT EXISTS idx_production_machine ON production_entries(machine_id);
    CREATE INDEX IF NOT EXISTS idx_production_operator ON production_entries(operator_id);
    CREATE INDEX IF NOT EXISTS idx_production_date ON production_entries(date);
    CREATE INDEX IF NOT EXISTS idx_issues_machine ON issues(machine_id);
    CREATE INDEX IF NOT EXISTS idx_issues_resolved ON issues(resolved);
    CREATE INDEX IF NOT EXISTS idx_challans_order ON challans(order_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_order ON invoices(order_id);
    CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_staff ON attendance(staff_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date);
    CREATE INDEX IF NOT EXISTS idx_bot_log_chat ON bot_log(chat_id);
    CREATE INDEX IF NOT EXISTS idx_leave_requests_staff ON leave_requests(staff_id);
    CREATE INDEX IF NOT EXISTS idx_leave_requests_status ON leave_requests(status);
  `);

  console.log('[DB] Database initialized successfully.');
  return database;
}

module.exports = { getDb, initDb };
