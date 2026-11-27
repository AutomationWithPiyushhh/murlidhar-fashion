'use strict';
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const { resolved, shift, date, machine_id } = req.query;
    let query = `
      SELECT i.*, m.name AS machine_name, u.name AS operator_name, r.name AS resolved_by_name
      FROM issues i
      JOIN machines m ON m.id = i.machine_id
      JOIN users u ON u.id = i.operator_id
      LEFT JOIN users r ON r.id = i.resolved_by
    `;
    const conds = [];
    const params = [];
    if (resolved !== undefined && resolved !== '') {
      conds.push('i.resolved = ?');
      params.push(Number(resolved) ? 1 : 0);
    }
    if (shift) { conds.push('i.shift = ?'); params.push(shift); }
    if (date) { conds.push('i.date = ?'); params.push(date); }
    if (machine_id) { conds.push('i.machine_id = ?'); params.push(machine_id); }
    if (req.user.role === 'operator') {
      conds.push('i.operator_id = ?');
      params.push(req.user.id);
    }
    if (conds.length) query += ' WHERE ' + conds.join(' AND ');
    query += ' ORDER BY i.resolved ASC, i.created_at DESC LIMIT 100';

    res.json(db.prepare(query).all(...params));
  } catch (err) {
    console.error('[Issues] list error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function create(req, res) {
  try {
    const { machine_id, shift, date, issue_type, note } = req.body;
    if (!machine_id || !issue_type) {
      return res.status(400).json({ error: 'machine_id and issue_type are required' });
    }
    const db = getDb();
    const effectiveDate = date || new Date().toISOString().slice(0, 10);
    const effectiveShift = ['day', 'night'].includes(shift) ? shift : 'day';
    const photo_path = req.file ? `/uploads/${req.file.filename}` : null;

    const result = db.prepare(
      `INSERT INTO issues (machine_id, operator_id, shift, date, issue_type, note, photo_path)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(machine_id, req.user.id, effectiveShift, effectiveDate, issue_type.trim(), note || null, photo_path);

    res.status(201).json({ id: result.lastInsertRowid, photo_path });
  } catch (err) {
    console.error('[Issues] create error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function resolve(req, res) {
  try {
    const db = getDb();
    const issue = db.prepare('SELECT id FROM issues WHERE id = ?').get(req.params.id);
    if (!issue) return res.status(404).json({ error: 'Issue not found' });

    db.prepare('UPDATE issues SET resolved = 1, resolved_by = ? WHERE id = ?')
      .run(req.user.id, req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('[Issues] resolve error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { list, create, resolve };
