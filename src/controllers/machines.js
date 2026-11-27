'use strict';
// machines controller - full implementation in Phase 2
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const machines = db.prepare('SELECT * FROM machines ORDER BY name').all();
    res.json(machines);
  } catch (err) {
    console.error('[Machines] list error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function get(req, res) {
  try {
    const db = getDb();
    const machine = db.prepare('SELECT * FROM machines WHERE id = ?').get(req.params.id);
    if (!machine) return res.status(404).json({ error: 'Machine not found' });
    res.json(machine);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function create(req, res) {
  try {
    const { name, heads, has_sequin } = req.body;
    if (!name || !heads) return res.status(400).json({ error: 'name and heads are required' });
    const db = getDb();
    const result = db.prepare(
      'INSERT INTO machines (name, heads, has_sequin) VALUES (?, ?, ?)'
    ).run(name, heads, has_sequin ? 1 : 0);
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (err) {
    console.error('[Machines] create error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function update(req, res) {
  try {
    const { name, heads, has_sequin, is_active } = req.body;
    const db = getDb();
    const machine = db.prepare('SELECT id FROM machines WHERE id = ?').get(req.params.id);
    if (!machine) return res.status(404).json({ error: 'Machine not found' });
    db.prepare(
      `UPDATE machines SET
        name = COALESCE(?, name),
        heads = COALESCE(?, heads),
        has_sequin = COALESCE(?, has_sequin),
        is_active = COALESCE(?, is_active)
       WHERE id = ?`
    ).run(name, heads, has_sequin != null ? (has_sequin ? 1 : 0) : null, is_active != null ? (is_active ? 1 : 0) : null, req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { list, get, create, update };
