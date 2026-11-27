'use strict';
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const { order_id, machine_id, operator_id, date } = req.query;
    // If operator role, force filter to self
    const effectiveOperatorId = req.user.role === 'operator' ? req.user.id : operator_id;
    let query = `
      SELECT pe.*, m.name AS machine_name, u.name AS operator_name, o.id AS order_ref
      FROM production_entries pe
      JOIN machines m ON m.id = pe.machine_id
      JOIN users u ON u.id = pe.operator_id
      JOIN orders o ON o.id = pe.order_id
    `;
    const params = [];
    const conds = [];
    if (order_id) { conds.push('pe.order_id = ?'); params.push(order_id); }
    if (machine_id) { conds.push('pe.machine_id = ?'); params.push(machine_id); }
    if (effectiveOperatorId) { conds.push('pe.operator_id = ?'); params.push(effectiveOperatorId); }
    if (date) { conds.push('pe.date = ?'); params.push(date); }
    if (conds.length) query += ' WHERE ' + conds.join(' AND ');
    query += ' ORDER BY pe.date DESC, pe.created_at DESC';
    res.json(db.prepare(query).all(...params));
  } catch (err) {
    console.error('[Production] list error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function get(req, res) {
  try {
    const db = getDb();
    const entry = db.prepare(`
      SELECT pe.*, m.name AS machine_name, u.name AS operator_name
      FROM production_entries pe
      JOIN machines m ON m.id = pe.machine_id
      JOIN users u ON u.id = pe.operator_id
      WHERE pe.id = ?
    `).get(req.params.id);
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    // Operators can only see own entries
    if (req.user.role === 'operator' && entry.operator_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    res.json(entry);
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function create(req, res) {
  try {
    const { order_id, machine_id, shift, date, start_counter, end_counter, sequin_used, stopped, stop_reason, quality_note } = req.body;
    if (!order_id || !machine_id || !shift || !date || start_counter == null || end_counter == null)
      return res.status(400).json({ error: 'order_id, machine_id, shift, date, start_counter and end_counter are required' });
    if (end_counter < start_counter)
      return res.status(400).json({ error: 'end_counter must be >= start_counter' });
    const db = getDb();
    // Operator can only create entries for themselves
    const operator_id = req.user.role === 'operator' ? req.user.id : (req.body.operator_id || req.user.id);
    const result = db.prepare(
      `INSERT INTO production_entries
        (order_id, machine_id, operator_id, shift, date, start_counter, end_counter, sequin_used, stopped, stop_reason, quality_note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(order_id, machine_id, operator_id, shift, date, start_counter, end_counter,
      sequin_used || 0, stopped ? 1 : 0, stop_reason || null, quality_note || null);
    res.status(201).json({ id: result.lastInsertRowid, stitches: end_counter - start_counter });
  } catch (err) {
    console.error('[Production] create error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function update(req, res) {
  try {
    const { sequin_used, stopped, stop_reason, quality_note } = req.body;
    const db = getDb();
    const entry = db.prepare('SELECT * FROM production_entries WHERE id = ?').get(req.params.id);
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    db.prepare(
      `UPDATE production_entries SET
        sequin_used = COALESCE(?, sequin_used),
        stopped = COALESCE(?, stopped),
        stop_reason = COALESCE(?, stop_reason),
        quality_note = COALESCE(?, quality_note)
       WHERE id = ?`
    ).run(sequin_used, stopped != null ? (stopped ? 1 : 0) : null, stop_reason, quality_note, req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

module.exports = { list, get, create, update };
