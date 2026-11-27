'use strict';
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const rows = db.prepare(`
      SELECT lr.*, s.name AS staff_name, s.shift AS staff_shift, u.name AS reviewed_by_name
      FROM leave_requests lr
      JOIN staff s ON s.id = lr.staff_id
      LEFT JOIN users u ON u.id = lr.reviewed_by
      ORDER BY lr.created_at DESC
    `).all();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function create(req, res) {
  try {
    const { staff_id, dates, note } = req.body;
    if (!staff_id || !dates) {
      return res.status(400).json({ error: 'staff_id and dates are required' });
    }
    const db = getDb();
    const result = db.prepare(
      'INSERT INTO leave_requests (staff_id, dates, note) VALUES (?, ?, ?)'
    ).run(staff_id, dates, note || null);
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function review(req, res) {
  try {
    const { status, review_note } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'status must be approved or rejected' });
    }
    const db = getDb();
    const leave = db.prepare('SELECT lr.*, s.shift FROM leave_requests lr JOIN staff s ON s.id = lr.staff_id WHERE lr.id = ?').get(req.params.id);
    if (!leave) return res.status(404).json({ error: 'Leave request not found' });

    db.prepare('UPDATE leave_requests SET status = ?, reviewed_by = ?, review_note = ? WHERE id = ?')
      .run(status, req.user.id, review_note || null, req.params.id);

    // If approved, mark absent in attendance for the requested date(s) (comma-separated YYYY-MM-DD)
    if (status === 'approved') {
      const dateList = String(leave.dates).split(',').map(d => d.trim()).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
      for (const d of dateList) {
        db.prepare(`
          INSERT INTO attendance (staff_id, date, shift, status, source, timestamp)
          VALUES (?, ?, ?, 'absent', 'manual', datetime('now'))
          ON CONFLICT(staff_id, date, shift) DO UPDATE SET status = 'absent', timestamp = datetime('now')
        `).run(leave.staff_id, d, leave.shift);
      }
    }

    res.json({ success: true, status });
  } catch (err) {
    console.error('[Leave] review error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { list, create, review };
