'use strict';
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const { from, to } = req.query;
    let query = 'SELECT * FROM expenses';
    const params = [];
    const conds = [];
    if (from) { conds.push('expense_date >= ?'); params.push(from); }
    if (to)   { conds.push('expense_date <= ?'); params.push(to); }
    if (conds.length) query += ' WHERE ' + conds.join(' AND ');
    query += ' ORDER BY expense_date DESC';
    res.json(db.prepare(query).all(...params));
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function create(req, res) {
  try {
    const { item, supplier, amount, expense_date, notes } = req.body;
    if (!item || !amount || !expense_date)
      return res.status(400).json({ error: 'item, amount and expense_date are required' });
    const db = getDb();
    const result = db.prepare(
      'INSERT INTO expenses (item, supplier, amount, expense_date, notes) VALUES (?, ?, ?, ?, ?)'
    ).run(item, supplier || null, amount, expense_date, notes || null);
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function update(req, res) {
  try {
    const { item, supplier, amount, expense_date, notes } = req.body;
    const db = getDb();
    const exp = db.prepare('SELECT id FROM expenses WHERE id = ?').get(req.params.id);
    if (!exp) return res.status(404).json({ error: 'Expense not found' });
    db.prepare(
      `UPDATE expenses SET
        item = COALESCE(?, item),
        supplier = COALESCE(?, supplier),
        amount = COALESCE(?, amount),
        expense_date = COALESCE(?, expense_date),
        notes = COALESCE(?, notes)
       WHERE id = ?`
    ).run(item, supplier, amount, expense_date, notes, req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function remove(req, res) {
  try {
    const db = getDb();
    const exp = db.prepare('SELECT id FROM expenses WHERE id = ?').get(req.params.id);
    if (!exp) return res.status(404).json({ error: 'Expense not found' });
    db.prepare('DELETE FROM expenses WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

module.exports = { list, create, update, remove };
