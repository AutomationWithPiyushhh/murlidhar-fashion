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
    query += ' ORDER BY a.date DESC, a.shift, s.name';
    res.json(db.prepare(query).all(...params));
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function upsert(req, res) {
  try {
    const { staff_id, date, shift, status } = req.body;
    if (!staff_id || !date || !shift || !status) {
      return res.status(400).json({ error: 'staff_id, date, shift and status are required' });
    }
    if (!['present', 'absent', 'no_response'].includes(status)) {
      return res.status(400).json({ error: 'status must be present, absent, or no_response' });
    }
    const db = getDb();
    const existing = db.prepare(
      'SELECT id, status FROM attendance WHERE staff_id = ? AND date = ? AND shift = ?'
    ).get(staff_id, date, shift);

    if (existing) {
      const old_status = existing.status;
      db.prepare("UPDATE attendance SET status = ?, source = ?, timestamp = datetime('now') WHERE id = ?")
        .run(status, 'manual', existing.id);
      if (old_status !== status) {
        db.prepare(
          'INSERT INTO attendance_log (attendance_id, old_status, new_status, changed_by) VALUES (?, ?, ?, ?)'
        ).run(existing.id, old_status, status, req.user.id);
      }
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
      `SELECT s.id AS staff_id, s.name, s.role,
              COALESCE(ro.shift, s.shift) AS shift,
              s.shift AS default_shift,
              ro.shift AS override_shift,
              a.status, a.source, a.timestamp
       FROM staff s
       LEFT JOIN roster_overrides ro ON ro.staff_id = s.id AND ro.date = ?
       LEFT JOIN attendance a ON a.staff_id = s.id AND a.date = ? AND a.shift = COALESCE(ro.shift, s.shift)
       WHERE s.is_active = 1 AND LOWER(s.role) != 'owner'
       ORDER BY COALESCE(ro.shift, s.shift), s.name`
    ).all(targetDate, targetDate);
    res.json({ date: targetDate, records: rows });
  } catch (err) {
    console.error('[Attendance] summary error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function dailyReport(req, res) {
  try {
    const db = getDb();
    const targetDate = req.query.date || new Date().toISOString().slice(0, 10);
    const rows = db.prepare(
      `SELECT s.id AS staff_id, s.name, s.role,
              COALESCE(ro.shift, s.shift) AS shift,
              COALESCE(a.status, 'unmarked') AS status, a.source
       FROM staff s
       LEFT JOIN roster_overrides ro ON ro.staff_id = s.id AND ro.date = ?
       LEFT JOIN attendance a ON a.staff_id = s.id AND a.date = ? AND a.shift = COALESCE(ro.shift, s.shift)
       WHERE s.is_active = 1 AND LOWER(s.role) != 'owner'
       ORDER BY shift, s.name`
    ).all(targetDate, targetDate);

    const byShift = { day: { present: [], absent: [], no_response: [], unmarked: [] }, night: { present: [], absent: [], no_response: [], unmarked: [] } };
    for (const r of rows) {
      const bucket = byShift[r.shift] || byShift.day;
      (bucket[r.status] || bucket.unmarked).push(r);
    }
    res.json({ date: targetDate, ...byShift });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function monthly(req, res) {
  try {
    const db = getDb();
    const month = req.query.month || new Date().toISOString().slice(0, 7); // YYYY-MM
    const likeMonth = `${month}%`;

    const staffList = db.prepare("SELECT id, name, role, shift, salary FROM staff WHERE is_active = 1 AND LOWER(role) != 'owner' ORDER BY name").all();
    const counts = db.prepare(`
      SELECT staff_id,
             SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present_days,
             SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent_days,
             SUM(CASE WHEN status = 'no_response' THEN 1 ELSE 0 END) AS no_response_days
      FROM attendance
      WHERE date LIKE ?
      GROUP BY staff_id
    `).all(likeMonth);

    const countMap = {};
    for (const c of counts) countMap[c.staff_id] = c;

    const summaryRows = staffList.map(s => {
      const c = countMap[s.id] || { present_days: 0, absent_days: 0, no_response_days: 0 };
      return { ...s, ...c };
    });

    res.json({ month, staff: summaryRows });
  } catch (err) {
    console.error('[Attendance] monthly error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function listOverrides(req, res) {
  try {
    const db = getDb();
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    const rows = db.prepare(`
      SELECT ro.*, s.name AS staff_name
      FROM roster_overrides ro
      JOIN staff s ON s.id = ro.staff_id
      WHERE ro.date >= ?
      ORDER BY ro.date, s.name
    `).all(date);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function setOverride(req, res) {
  try {
    const { staff_id, date, shift } = req.body;
    if (!staff_id || !date || !['day', 'night'].includes(shift)) {
      return res.status(400).json({ error: 'staff_id, date, and shift (day/night) are required' });
    }
    const db = getDb();
    db.prepare(`
      INSERT INTO roster_overrides (staff_id, date, shift, created_by)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(staff_id, date) DO UPDATE SET shift = excluded.shift, created_by = excluded.created_by
    `).run(staff_id, date, shift, req.user.id);
    res.json({ success: true });
  } catch (err) {
    console.error('[Attendance] setOverride error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { list, upsert, summary, dailyReport, monthly, listOverrides, setOverride };
