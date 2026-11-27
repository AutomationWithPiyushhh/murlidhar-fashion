'use strict';
const crypto = require('crypto');
const { getDb } = require('../db/init');

const VALID_ROLES = ['operator', 'supervisor', 'thread_cutting', 'admin', 'owner'];
const VALID_SHIFTS = ['day', 'night'];

function list(req, res) {
  try {
    const db = getDb();
    const rows = db.prepare(
      'SELECT id, name, role, shift, salary, telegram_chat_id, link_code, is_active, created_at FROM staff ORDER BY name'
    ).all();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function get(req, res) {
  try {
    const db = getDb();
    const row = db.prepare(
      'SELECT id, name, role, shift, salary, telegram_chat_id, link_code, is_active, created_at FROM staff WHERE id = ?'
    ).get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Staff not found' });
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function create(req, res) {
  try {
    const { name, role, shift, salary } = req.body;
    if (!name || !role || !shift) {
      return res.status(400).json({ error: 'name, role and shift are required' });
    }
    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: `role must be one of: ${VALID_ROLES.join(', ')}` });
    }
    if (!VALID_SHIFTS.includes(shift)) {
      return res.status(400).json({ error: 'shift must be day or night' });
    }
    const db = getDb();
    const result = db.prepare(
      'INSERT INTO staff (name, role, shift, salary, is_active) VALUES (?, ?, ?, ?, 1)'
    ).run(name.trim(), role, shift, Number(salary) || 0);
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (err) {
    console.error('[Staff] create error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function update(req, res) {
  try {
    const { name, role, shift, salary, is_active } = req.body;
    if (role && !VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: `role must be one of: ${VALID_ROLES.join(', ')}` });
    }
    if (shift && !VALID_SHIFTS.includes(shift)) {
      return res.status(400).json({ error: 'shift must be day or night' });
    }
    const db = getDb();
    const existing = db.prepare('SELECT id FROM staff WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Staff not found' });

    db.prepare(
      `UPDATE staff SET
        name = COALESCE(?, name),
        role = COALESCE(?, role),
        shift = COALESCE(?, shift),
        salary = COALESCE(?, salary),
        is_active = COALESCE(?, is_active)
       WHERE id = ?`
    ).run(
      name ? name.trim() : null,
      role || null,
      shift || null,
      salary != null ? Number(salary) : null,
      is_active != null ? (is_active ? 1 : 0) : null,
      req.params.id
    );
    res.json({ success: true });
  } catch (err) {
    console.error('[Staff] update error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function generateLinkCode(req, res) {
  try {
    const db = getDb();
    const staff = db.prepare('SELECT id, name, telegram_chat_id FROM staff WHERE id = ?').get(req.params.id);
    if (!staff) return res.status(404).json({ error: 'Staff not found' });

    const code = 'MF' + crypto.randomBytes(3).toString('hex').toUpperCase();
    db.prepare('UPDATE staff SET link_code = ? WHERE id = ?').run(code, staff.id);
    res.json({ staff_id: staff.id, name: staff.name, link_code: code });
  } catch (err) {
    console.error('[Staff] generateLinkCode error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function unlink(req, res) {
  try {
    const db = getDb();
    const staff = db.prepare('SELECT id FROM staff WHERE id = ?').get(req.params.id);
    if (!staff) return res.status(404).json({ error: 'Staff not found' });

    db.prepare('UPDATE staff SET telegram_chat_id = NULL, link_code = NULL WHERE id = ?').run(staff.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { list, get, create, update, generateLinkCode, unlink };
