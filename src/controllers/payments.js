'use strict';
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);
    const rows = db.prepare(`
      SELECT p.*, i.invoice_number, i.total_amount, i.due_date,
             CASE WHEN i.due_date < ? THEN 1 ELSE 0 END AS invoice_past_due
      FROM payments p
      JOIN invoices i ON i.id = p.invoice_id
      ORDER BY p.payment_date DESC, p.id DESC
    `).all(today);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function outstanding(req, res) {
  try {
    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);
    const rows = db.prepare(`
      SELECT i.id, i.order_id, i.invoice_number, i.invoice_date, i.due_date, i.total_amount,
             p.name AS party_name,
             COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.invoice_id = i.id), 0) AS paid_amount
      FROM invoices i
      JOIN orders o ON o.id = i.order_id
      JOIN parties p ON p.id = o.party_id
      ORDER BY i.due_date ASC
    `).all().map((inv) => {
      const balance = Number((inv.total_amount - inv.paid_amount).toFixed(2));
      return {
        ...inv,
        balance,
        is_overdue: balance > 0.01 && inv.due_date < today,
      };
    }).filter((inv) => inv.balance > 0.01);

    res.json(rows);
  } catch (err) {
    console.error('[Payments] outstanding error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function create(req, res) {
  try {
    const { invoice_id, amount, payment_date, notes } = req.body;
    if (!invoice_id || !amount || !payment_date) {
      return res.status(400).json({ error: 'invoice_id, amount and payment_date are required' });
    }
    const amt = Number(amount);
    if (Number.isNaN(amt) || amt <= 0) {
      return res.status(400).json({ error: 'amount must be > 0' });
    }

    const db = getDb();
    const inv = db.prepare('SELECT id, order_id, total_amount FROM invoices WHERE id = ?').get(invoice_id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });

    const result = db.prepare(
      'INSERT INTO payments (invoice_id, amount, payment_date, notes) VALUES (?, ?, ?, ?)'
    ).run(invoice_id, amt, payment_date, notes || null);

    const totalPaid = db.prepare('SELECT COALESCE(SUM(amount), 0) AS paid FROM payments WHERE invoice_id = ?').get(invoice_id);
    const fullyPaid = totalPaid.paid >= inv.total_amount - 0.01;
    if (fullyPaid) {
      db.prepare("UPDATE orders SET status = 'paid' WHERE id = ?").run(inv.order_id);
    }

    res.status(201).json({
      id: result.lastInsertRowid,
      paid_total: Number(totalPaid.paid.toFixed(2)),
      balance: Number(Math.max(0, inv.total_amount - totalPaid.paid).toFixed(2)),
      fully_paid: fullyPaid,
    });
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
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { list, outstanding, create, getByInvoice };
