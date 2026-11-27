'use strict';
const { getDb } = require('../db/init');

const VALID_STATUSES = ['received', 'in_production', 'completed', 'billed', 'paid'];

function list(req, res) {
  try {
    const db = getDb();
    const { status, party_id } = req.query;
    let query = `
      SELECT o.*, p.name AS party_name, d.name AS design_name, d.stitch_count AS design_stitches,
             COALESCE((SELECT SUM(pe.stitches) FROM production_entries pe WHERE pe.order_id = o.id), 0) AS total_stitches
      FROM orders o
      JOIN parties p ON p.id = o.party_id
      JOIN designs d ON d.id = o.design_id
    `;
    const params = [];
    const conditions = [];
    if (status) { conditions.push('o.status = ?'); params.push(status); }
    if (party_id) { conditions.push('o.party_id = ?'); params.push(party_id); }
    if (conditions.length) query += ' WHERE ' + conditions.join(' AND ');
    query += ' ORDER BY o.created_at DESC, o.id DESC';
    res.json(db.prepare(query).all(...params));
  } catch (err) {
    console.error('[Orders] list error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function get(req, res) {
  try {
    const db = getDb();
    const order = db.prepare(`
      SELECT o.*, p.name AS party_name, p.gstin AS party_gstin, p.address AS party_address,
             p.payment_terms_days, d.name AS design_name, d.stitch_count AS design_stitches,
             COALESCE((SELECT SUM(pe.stitches) FROM production_entries pe WHERE pe.order_id = o.id), 0) AS total_stitches
      FROM orders o
      JOIN parties p ON p.id = o.party_id
      JOIN designs d ON d.id = o.design_id
      WHERE o.id = ?
    `).get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const entries = db.prepare(`
      SELECT pe.*, m.name AS machine_name, u.name AS operator_name
      FROM production_entries pe
      JOIN machines m ON m.id = pe.machine_id
      JOIN users u ON u.id = pe.operator_id
      WHERE pe.order_id = ?
      ORDER BY pe.date DESC, pe.created_at DESC
    `).all(req.params.id);

    res.json({ ...order, production_entries: entries });
  } catch (err) {
    console.error('[Orders] get error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function productionSummary(req, res) {
  try {
    const db = getDb();
    const order = db.prepare('SELECT id FROM orders WHERE id = ?').get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const totals = db.prepare(`
      SELECT COUNT(*) AS entry_count, COALESCE(SUM(stitches), 0) AS total_stitches
      FROM production_entries WHERE order_id = ?
    `).get(req.params.id);

    const byMachine = db.prepare(`
      SELECT m.name AS machine_name, COUNT(*) AS entries, COALESCE(SUM(pe.stitches), 0) AS stitches
      FROM production_entries pe
      JOIN machines m ON m.id = pe.machine_id
      WHERE pe.order_id = ?
      GROUP BY pe.machine_id
    `).all(req.params.id);

    res.json({
      order_id: Number(req.params.id),
      entry_count: totals.entry_count,
      total_stitches: totals.total_stitches,
      by_machine: byMachine,
    });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function create(req, res) {
  try {
    const { party_id, design_id, quantity_pieces, than_received, rate_per_1000, thread_charge, due_date } = req.body;
    if (!party_id || !design_id || !quantity_pieces || !rate_per_1000) {
      return res.status(400).json({ error: 'party_id, design_id, quantity_pieces and rate_per_1000 are required' });
    }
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
    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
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
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function updateStatus(req, res) {
  try {
    const { status } = req.body;
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ error: `Status must be one of: ${VALID_STATUSES.join(', ')}` });
    }
    const db = getDb();
    const order = db.prepare('SELECT id FROM orders WHERE id = ?').get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, req.params.id);
    res.json({ success: true, status });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { list, get, productionSummary, create, update, updateStatus };
