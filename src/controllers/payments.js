'use strict';
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const rows = db.prepare(
      `SELECT p.*, i.invoice_number, i.total_amount
       FROM payments p JOIN invoices i ON i.id = p.invoice_id
       ORDER BY p.payment_date DESC`
    ).all();
    res.json(rows);
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function create(req, res) {
  try {
    const { invoice_id, amount, payment_date, notes } = req.body;
    if (!invoice_id || !amount || !payment_date)
      return res.status(400).json({ error: 'invoice_id, amount and payment_date are required' });
    const db = getDb();
    const result = db.prepare(
      'INSERT INTO payments (invoice_id, amount, payment_date, notes) VALUES (?, ?, ?, ?)'
    ).run(invoice_id, amount, payment_date, notes || null);

    // Check if invoice is fully paid
    const inv = db.prepare('SELECT total_amount FROM invoices WHERE id = ?').get(invoice_id);
    const totalPaid = db.prepare('SELECT SUM(amount) AS paid FROM payments WHERE invoice_id = ?').get(invoice_id);
    if (inv && totalPaid && totalPaid.paid >= inv.total_amount) {
      // Update order status to paid
      const order = db.prepare('SELECT order_id FROM invoices WHERE id = ?').get(invoice_id);
      if (order) db.prepare("UPDATE orders SET status = 'paid' WHERE id = ?").run(order.order_id);
    }

    res.status(201).json({ id: result.lastInsertRowid });
  } catch (err) {
    console.error('[Payments] create error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function getByInvoice(req, res) {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date').all(req.params.invoiceId);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

module.exports = { list, create, getByInvoice };
