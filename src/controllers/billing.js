'use strict';
const { getDb } = require('../db/init');

function _nextNumber(db, prefix, table, field) {
  const year = new Date().getFullYear();
  const like = `${prefix}-${year}-%`;
  const last = db.prepare(`SELECT ${field} FROM ${table} WHERE ${field} LIKE ? ORDER BY id DESC LIMIT 1`).get(like);
  let seq = 1;
  if (last) {
    const parts = last[field].split('-');
    seq = parseInt(parts[parts.length - 1], 10) + 1;
  }
  return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
}

function listChallans(req, res) {
  try {
    const db = getDb();
    const rows = db.prepare(
      `SELECT c.*, o.id AS order_id, p.name AS party_name
       FROM challans c JOIN orders o ON o.id = c.order_id JOIN parties p ON p.id = o.party_id
       ORDER BY c.challan_date DESC`
    ).all();
    res.json(rows);
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function createChallan(req, res) {
  try {
    const { order_id, challan_date, than_count, pieces_count } = req.body;
    if (!order_id || !challan_date)
      return res.status(400).json({ error: 'order_id and challan_date are required' });
    const db = getDb();
    const challan_number = _nextNumber(db, 'CH', 'challans', 'challan_number');
    const result = db.prepare(
      `INSERT INTO challans (order_id, challan_number, challan_date, than_count, pieces_count)
       VALUES (?, ?, ?, ?, ?)`
    ).run(order_id, challan_number, challan_date, than_count || 0, pieces_count || 0);
    res.status(201).json({ id: result.lastInsertRowid, challan_number });
  } catch (err) {
    console.error('[Billing] createChallan error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function listInvoices(req, res) {
  try {
    const db = getDb();
    const rows = db.prepare(
      `SELECT i.*, p.name AS party_name, o.id AS order_ref
       FROM invoices i JOIN orders o ON o.id = i.order_id JOIN parties p ON p.id = o.party_id
       ORDER BY i.invoice_date DESC`
    ).all();
    res.json(rows);
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function getInvoice(req, res) {
  try {
    const db = getDb();
    const inv = db.prepare(`
      SELECT i.*, p.name AS party_name, p.gstin, p.address, p.payment_terms_days
      FROM invoices i JOIN orders o ON o.id = i.order_id JOIN parties p ON p.id = o.party_id
      WHERE i.id = ?
    `).get(req.params.id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });
    res.json(inv);
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function createInvoice(req, res) {
  try {
    const { order_id, challan_id, invoice_date, total_stitches, thread_charge } = req.body;
    if (!order_id || !invoice_date || total_stitches == null)
      return res.status(400).json({ error: 'order_id, invoice_date and total_stitches are required' });
    const db = getDb();

    const order = db.prepare(
      `SELECT o.*, p.payment_terms_days FROM orders o JOIN parties p ON p.id = o.party_id WHERE o.id = ?`
    ).get(order_id);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    // Business calculation
    const stitch_amount = (total_stitches / 1000) * order.rate_per_1000;
    const tc = thread_charge != null ? thread_charge : order.thread_charge;
    const subtotal = stitch_amount + tc;
    const gst_amount = subtotal * 0.05;
    const total_amount = subtotal + gst_amount;
    const due_days = order.payment_terms_days || 65;
    const invDate = new Date(invoice_date);
    invDate.setDate(invDate.getDate() + due_days);
    const due_date = invDate.toISOString().slice(0, 10);

    const invoice_number = _nextNumber(db, 'INV', 'invoices', 'invoice_number');

    const result = db.prepare(
      `INSERT INTO invoices (order_id, challan_id, invoice_number, invoice_date, total_stitches,
        stitch_amount, thread_charge, subtotal, gst_amount, total_amount, due_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(order_id, challan_id || null, invoice_number, invoice_date, total_stitches,
      stitch_amount, tc, subtotal, gst_amount, total_amount, due_date);

    // Update order status to billed
    db.prepare("UPDATE orders SET status = 'billed' WHERE id = ?").run(order_id);

    res.status(201).json({
      id: result.lastInsertRowid,
      invoice_number,
      stitch_amount: stitch_amount.toFixed(2),
      thread_charge: tc,
      subtotal: subtotal.toFixed(2),
      gst_amount: gst_amount.toFixed(2),
      total_amount: total_amount.toFixed(2),
      due_date,
    });
  } catch (err) {
    console.error('[Billing] createInvoice error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { listChallans, createChallan, listInvoices, getInvoice, createInvoice };
