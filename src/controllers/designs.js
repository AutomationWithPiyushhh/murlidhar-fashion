'use strict';
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM designs ORDER BY name').all();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function get(req, res) {
  try {
    const db = getDb();
    const row = db.prepare('SELECT * FROM designs WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Design not found' });
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function create(req, res) {
  try {
    const { name, stitch_count, default_rate, has_sequin, notes, approval_status, approval_date } = req.body;
    if (!name || !stitch_count || !default_rate) {
      return res.status(400).json({ error: 'name, stitch_count and default_rate are required' });
    }
    const db = getDb();
    const image_path = req.file ? `/uploads/${req.file.filename}` : null;
    const status = approval_status === 'approved' ? 'approved' : 'pending';
    const appDate = status === 'approved' ? (approval_date || new Date().toISOString().slice(0, 10)) : null;

    const result = db.prepare(
      `INSERT INTO designs (name, stitch_count, default_rate, has_sequin, image_path, approval_status, approval_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      name.trim(),
      Number(stitch_count),
      Number(default_rate),
      has_sequin === true || has_sequin === 1 || has_sequin === '1' || has_sequin === 'true' ? 1 : 0,
      image_path,
      status,
      appDate,
      notes || null
    );
    res.status(201).json({ id: result.lastInsertRowid, image_path });
  } catch (err) {
    console.error('[Designs] create error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function update(req, res) {
  try {
    const { name, stitch_count, default_rate, has_sequin, notes, approval_status, approval_date } = req.body;
    const db = getDb();
    const design = db.prepare('SELECT * FROM designs WHERE id = ?').get(req.params.id);
    if (!design) return res.status(404).json({ error: 'Design not found' });

    const image_path = req.file ? `/uploads/${req.file.filename}` : null;
    const sequinVal = has_sequin != null
      ? (has_sequin === true || has_sequin === 1 || has_sequin === '1' || has_sequin === 'true' ? 1 : 0)
      : null;

    let appDate = null;
    if (approval_status === 'approved') {
      appDate = approval_date || design.approval_date || new Date().toISOString().slice(0, 10);
    } else if (approval_status === 'pending') {
      appDate = null;
    } else {
      appDate = design.approval_date;
    }

    db.prepare(
      `UPDATE designs SET
        name = COALESCE(?, name),
        stitch_count = COALESCE(?, stitch_count),
        default_rate = COALESCE(?, default_rate),
        has_sequin = COALESCE(?, has_sequin),
        image_path = COALESCE(?, image_path),
        notes = COALESCE(?, notes),
        approval_status = COALESCE(?, approval_status),
        approval_date = ?
       WHERE id = ?`
    ).run(
      name ? name.trim() : null,
      stitch_count != null ? Number(stitch_count) : null,
      default_rate != null ? Number(default_rate) : null,
      sequinVal,
      image_path,
      notes !== undefined ? notes : null,
      approval_status || null,
      appDate,
      req.params.id
    );
    res.json({ success: true });
  } catch (err) {
    console.error('[Designs] update error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function uploadImage(req, res) {
  try {
    if (!req.file) return res.status(400).json({ error: 'Image file is required' });
    const db = getDb();
    const design = db.prepare('SELECT id FROM designs WHERE id = ?').get(req.params.id);
    if (!design) return res.status(404).json({ error: 'Design not found' });

    const image_path = `/uploads/${req.file.filename}`;
    db.prepare('UPDATE designs SET image_path = ? WHERE id = ?').run(image_path, req.params.id);
    res.json({ success: true, image_path });
  } catch (err) {
    console.error('[Designs] uploadImage error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function updateApproval(req, res) {
  try {
    const { approval_status, approval_date } = req.body;
    if (!['pending', 'approved'].includes(approval_status)) {
      return res.status(400).json({ error: 'approval_status must be pending or approved' });
    }
    const db = getDb();
    const design = db.prepare('SELECT id FROM designs WHERE id = ?').get(req.params.id);
    if (!design) return res.status(404).json({ error: 'Design not found' });

    const appDate = approval_status === 'approved'
      ? (approval_date || new Date().toISOString().slice(0, 10))
      : null;

    db.prepare('UPDATE designs SET approval_status = ?, approval_date = ? WHERE id = ?')
      .run(approval_status, appDate, req.params.id);
    res.json({ success: true, approval_status, approval_date: appDate });
  } catch (err) {
    console.error('[Designs] updateApproval error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { list, get, create, update, uploadImage, updateApproval };
