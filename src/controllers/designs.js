'use strict';
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM designs ORDER BY name').all();
    res.json(rows);
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function get(req, res) {
  try {
    const db = getDb();
    const row = db.prepare('SELECT * FROM designs WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Design not found' });
    res.json(row);
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function create(req, res) {
  try {
    const { name, stitch_count, default_rate, has_sequin, notes } = req.body;
    if (!name || !stitch_count || !default_rate)
      return res.status(400).json({ error: 'name, stitch_count and default_rate are required' });
    const db = getDb();
    const image_path = req.file ? `/uploads/${req.file.filename}` : null;
    const result = db.prepare(
      `INSERT INTO designs (name, stitch_count, default_rate, has_sequin, image_path, notes)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(name, stitch_count, default_rate, has_sequin ? 1 : 0, image_path, notes || null);
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (err) {
    console.error('[Designs] create error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function update(req, res) {
  try {
    const { name, stitch_count, default_rate, has_sequin, notes, approval_status } = req.body;
    const db = getDb();
    const design = db.prepare('SELECT id FROM designs WHERE id = ?').get(req.params.id);
    if (!design) return res.status(404).json({ error: 'Design not found' });
    const approval_date = approval_status === 'approved' ? new Date().toISOString().slice(0, 10) : null;
    db.prepare(
      `UPDATE designs SET
        name = COALESCE(?, name),
        stitch_count = COALESCE(?, stitch_count),
        default_rate = COALESCE(?, default_rate),
        has_sequin = COALESCE(?, has_sequin),
        notes = COALESCE(?, notes),
        approval_status = COALESCE(?, approval_status),
        approval_date = COALESCE(?, approval_date)
       WHERE id = ?`
    ).run(name, stitch_count, default_rate, has_sequin != null ? (has_sequin ? 1 : 0) : null,
      notes, approval_status, approval_date, req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

module.exports = { list, get, create, update };
