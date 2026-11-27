'use strict';
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM parties ORDER BY name').all();
    res.json(rows);
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function get(req, res) {
  try {
    const db = getDb();
    const row = db.prepare('SELECT * FROM parties WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Party not found' });
    res.json(row);
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function create(req, res) {
  try {
    const { name, gstin, address, payment_terms_days } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });
    const db = getDb();
    const result = db.prepare(
      'INSERT INTO parties (name, gstin, address, payment_terms_days) VALUES (?, ?, ?, ?)'
    ).run(name, gstin || null, address || null, payment_terms_days || 65);
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function update(req, res) {
  try {
    const { name, gstin, address, payment_terms_days, is_active } = req.body;
    const db = getDb();
    const party = db.prepare('SELECT id FROM parties WHERE id = ?').get(req.params.id);
    if (!party) return res.status(404).json({ error: 'Party not found' });
    db.prepare(
      `UPDATE parties SET
        name = COALESCE(?, name),
        gstin = COALESCE(?, gstin),
        address = COALESCE(?, address),
        payment_terms_days = COALESCE(?, payment_terms_days),
        is_active = COALESCE(?, is_active)
       WHERE id = ?`
    ).run(name, gstin, address, payment_terms_days, is_active != null ? (is_active ? 1 : 0) : null, req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

module.exports = { list, get, create, update };
