'use strict';
const bcrypt = require('bcryptjs');
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const rows = db.prepare(
      'SELECT id, name, role, username, telegram_chat_id, is_active, created_at FROM users ORDER BY name'
    ).all();
    res.json(rows);
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function get(req, res) {
  try {
    const db = getDb();
    const user = db.prepare(
      'SELECT id, name, role, username, telegram_chat_id, is_active, created_at FROM users WHERE id = ?'
    ).get(req.params.id);
    if (!user) return res.status(404).json({ error: 'Staff not found' });
    res.json(user);
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function create(req, res) {
  try {
    const { name, role, username, password, telegram_chat_id } = req.body;
    if (!name || !role || !username || !password)
      return res.status(400).json({ error: 'name, role, username and password are required' });
    const validRoles = ['owner','admin','supervisor','operator'];
    if (!validRoles.includes(role))
      return res.status(400).json({ error: `role must be one of: ${validRoles.join(', ')}` });
    const db = getDb();
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existing) return res.status(409).json({ error: 'Username already exists' });
    const password_hash = bcrypt.hashSync(password, 10);
    const result = db.prepare(
      `INSERT INTO users (name, role, username, password_hash, telegram_chat_id)
       VALUES (?, ?, ?, ?, ?)`
    ).run(name, role, username, password_hash, telegram_chat_id || null);
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (err) {
    console.error('[Staff] create error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function update(req, res) {
  try {
    const { name, telegram_chat_id, is_active, password } = req.body;
    const db = getDb();
    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
    if (!user) return res.status(404).json({ error: 'Staff not found' });
    if (password) {
      const hash = bcrypt.hashSync(password, 10);
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.params.id);
    }
    db.prepare(
      `UPDATE users SET
        name = COALESCE(?, name),
        telegram_chat_id = COALESCE(?, telegram_chat_id),
        is_active = COALESCE(?, is_active)
       WHERE id = ?`
    ).run(name, telegram_chat_id, is_active != null ? (is_active ? 1 : 0) : null, req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

module.exports = { list, get, create, update };
