'use strict';
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const { status, party_id } = req.query;
    let query = `
      SELECT o.*, p.name AS party_name, d.name AS design_name
      FROM orders o
      JOIN parties p ON p.id = o.party_id
      JOIN designs d ON d.id = o.design_id
    `;
    const params = [];
    const conditions = [];
    if (status) { conditions.push('o.status = ?'); params.push(status); }
    if (party_id) { conditions.push('o.party_id = ?'); params.push(party_id); }
    if (conditions.length) query += ' WHERE ' + conditions.join(' AND ');
    query += ' ORDER BY o.created_at DESC';
    res.json(db.prepare(query).all(...params));
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function get(req, res) {
  try {
    const db = getDb();
    const order = db.prepare(`
      SELECT o.*, p.name AS party_name, d.name AS design_name, d.stitch_count
      FROM orders o
      JOIN parties p ON p.id = o.party_id
      JOIN designs d ON d.id = o.design_id
      WHERE o.id = ?
    `).get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json(order);
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function create(req, res) {
  try {
    const { party_id, design_id, quantity_pieces, than_received, rate_per_1000, thread_charge, due_date } = req.body;
    if (!party_id || !design_id || !quantity_pieces || !rate_per_1000)
      return res.status(400).json({ error: 'party_id, design_id, quantity_pieces and rate_per_1000 are required' });
    const db = getDb();
    const result = db.prepare(
      `INSERT INTO orders (party_id, design_id, quantity_pieces, than_received, rate_per_1000, thread_charge, due_date)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(party_id, design_id, quantity_pieces, than_received || 0, rate_per_1000, thread_charge || 0, due_date || null);
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (err) {
    console.error('[Orders] create error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function update(req, res) {
  try {
    const { quantity_pieces, than_received, rate_per_1000, thread_charge, due_date, status } = req.body;
    const db = getDb();
    const order = db.prepare('SELECT id FROM orders WHERE id = ?').get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    db.prepare(
      `UPDATE orders SET
        quantity_pieces = COALESCE(?, quantity_pieces),
        than_received = COALESCE(?, than_received),
        rate_per_1000 = COALESCE(?, rate_per_1000),
        thread_charge = COALESCE(?, thread_charge),
        due_date = COALESCE(?, due_date),
        status = COALESCE(?, status)
       WHERE id = ?`
    ).run(quantity_pieces, than_received, rate_per_1000, thread_charge, due_date, status, req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

module.exports = { list, get, create, update };
