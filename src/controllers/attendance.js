'use strict';
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const { staff_id, date, shift, status } = req.query;
    let query = `
      SELECT a.*, s.name AS staff_name, s.role AS staff_role
      FROM attendance a JOIN staff s ON s.id = a.staff_id
    `;
    const params = [];
    const conds = [];
    if (staff_id) { conds.push('a.staff_id = ?'); params.push(staff_id); }
    if (date)     { conds.push('a.date = ?');     params.push(date); }
    if (shift)    { conds.push('a.shift = ?');    params.push(shift); }
    if (status)   { conds.push('a.status = ?');   params.push(status); }
    if (conds.length) query += ' WHERE ' + conds.join(' AND ');
    query += ' ORDER BY a.date DESC, a.shift';
    res.json(db.prepare(query).all(...params));
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

function upsert(req, res) {
  try {
    const { staff_id, date, shift, status } = req.body;
    if (!staff_id || !date || !shift || !status)
      return res.status(400).json({ error: 'staff_id, date, shift and status are required' });
    const db = getDb();
    // Get existing
    const existing = db.prepare(
      'SELECT id, status FROM attendance WHERE staff_id = ? AND date = ? AND shift = ?'
    ).get(staff_id, date, shift);

    if (existing) {
      const old_status = existing.status;
      db.prepare('UPDATE attendance SET status = ?, source = ?, timestamp = datetime("now") WHERE id = ?')
        .run(status, 'manual', existing.id);
      db.prepare(
        'INSERT INTO attendance_log (attendance_id, old_status, new_status, changed_by) VALUES (?, ?, ?, ?)'
      ).run(existing.id, old_status, status, req.user.id);
      return res.json({ id: existing.id, updated: true });
    }

    const result = db.prepare(
      `INSERT INTO attendance (staff_id, date, shift, status, source, timestamp)
       VALUES (?, ?, ?, ?, 'manual', datetime('now'))`
    ).run(staff_id, date, shift, status);
    res.status(201).json({ id: result.lastInsertRowid, updated: false });
  } catch (err) {
    console.error('[Attendance] upsert error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function summary(req, res) {
  try {
    const { date } = req.query;
    const db = getDb();
    const targetDate = date || new Date().toISOString().slice(0, 10);
    const rows = db.prepare(
      `SELECT s.name, s.shift, a.status, a.source
       FROM staff s
       LEFT JOIN attendance a ON a.staff_id = s.id AND a.date = ? AND a.shift = s.shift
       WHERE s.is_active = 1
       ORDER BY s.shift, s.name`
    ).all(targetDate);
    res.json({ date: targetDate, records: rows });
  } catch (err) { res.status(500).json({ error: 'Internal server error' }); }
}

module.exports = { list, upsert, summary };
