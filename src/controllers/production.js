'use strict';
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const { order_id, machine_id, operator_id, shift, date } = req.query;
    const effectiveOperatorId = req.user.role === 'operator' ? req.user.id : operator_id;

    let query = `
      SELECT pe.*, m.name AS machine_name, u.name AS operator_name,
             o.id AS order_ref, d.name AS design_name
      FROM production_entries pe
      JOIN machines m ON m.id = pe.machine_id
      JOIN users u ON u.id = pe.operator_id
      JOIN orders o ON o.id = pe.order_id
      JOIN designs d ON d.id = o.design_id
    `;
    const params = [];
    const conds = [];
    if (order_id) { conds.push('pe.order_id = ?'); params.push(order_id); }
    if (machine_id) { conds.push('pe.machine_id = ?'); params.push(machine_id); }
    if (effectiveOperatorId) { conds.push('pe.operator_id = ?'); params.push(effectiveOperatorId); }
    if (shift) { conds.push('pe.shift = ?'); params.push(shift); }
    if (date) { conds.push('pe.date = ?'); params.push(date); }
    if (conds.length) query += ' WHERE ' + conds.join(' AND ');
    query += ' ORDER BY pe.date DESC, pe.created_at DESC';

    res.json(db.prepare(query).all(...params));
  } catch (err) {
    console.error('[Production] list error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function myEntries(req, res) {
  try {
    const db = getDb();
    const rows = db.prepare(`
      SELECT pe.*, m.name AS machine_name, d.name AS design_name, o.id AS order_ref
      FROM production_entries pe
      JOIN machines m ON m.id = pe.machine_id
      JOIN orders o ON o.id = pe.order_id
      JOIN designs d ON d.id = o.design_id
      WHERE pe.operator_id = ?
      ORDER BY pe.date DESC, pe.created_at DESC
      LIMIT 100
    `).all(req.user.id);
    res.json(rows);
  } catch (err) {
    console.error('[Production] myEntries error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function shiftSummary(req, res) {
  try {
    const db = getDb();
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    const shift = req.query.shift || 'night';

    const machines = db.prepare('SELECT id, name, heads, has_sequin FROM machines WHERE is_active = 1 ORDER BY name').all();
    const entries = db.prepare(`
      SELECT pe.*, d.name AS design_name, u.name AS operator_name
      FROM production_entries pe
      JOIN orders o ON o.id = pe.order_id
      JOIN designs d ON d.id = o.design_id
      JOIN users u ON u.id = pe.operator_id
      WHERE pe.date = ? AND pe.shift = ?
      ORDER BY pe.created_at DESC
    `).all(date, shift);

    const openIssues = db.prepare(
      'SELECT machine_id, issue_type, note FROM issues WHERE resolved = 0'
    ).all();

    const summary = machines.map((m) => {
      const mEntries = entries.filter((e) => e.machine_id === m.id);
      const totalStitches = mEntries.reduce((sum, e) => sum + (e.stitches || 0), 0);
      const latest = mEntries[0] || null;
      const mIssue = openIssues.find((i) => i.machine_id === m.id);
      let status = 'idle';
      if ((latest && latest.stopped) || mIssue) {
        status = 'stopped';
      } else if (mEntries.length > 0) {
        status = 'running';
      }
      return {
        machine_id: m.id,
        machine_name: m.name,
        heads: m.heads,
        design_name: latest ? latest.design_name : null,
        order_id: latest ? latest.order_id : null,
        operator_name: latest ? latest.operator_name : null,
        stitches: totalStitches,
        entries_count: mEntries.length,
        status,
        stop_reason: latest?.stop_reason || mIssue?.note || null,
      };
    });

    res.json({ date, shift, machines: summary });
  } catch (err) {
    console.error('[Production] shiftSummary error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function get(req, res) {
  try {
    const db = getDb();
    const entry = db.prepare(`
      SELECT pe.*, m.name AS machine_name, u.name AS operator_name, d.name AS design_name
      FROM production_entries pe
      JOIN machines m ON m.id = pe.machine_id
      JOIN users u ON u.id = pe.operator_id
      JOIN orders o ON o.id = pe.order_id
      JOIN designs d ON d.id = o.design_id
      WHERE pe.id = ?
    `).get(req.params.id);
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    if (req.user.role === 'operator' && entry.operator_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    res.json(entry);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function create(req, res) {
  try {
    const { order_id, machine_id, shift, date, start_counter, end_counter, sequin_used, stopped, stop_reason, quality_note } = req.body;
    if (!order_id || !machine_id || !shift || !date || start_counter == null || end_counter == null) {
      return res.status(400).json({ error: 'order_id, machine_id, shift, date, start_counter and end_counter are required' });
    }
    if (!['day', 'night'].includes(shift)) {
      return res.status(400).json({ error: 'shift must be day or night' });
    }
    const start = Number(start_counter);
    const end = Number(end_counter);
    if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
      return res.status(400).json({ error: 'end_counter must be >= start_counter' });
    }

    const db = getDb();
    const operator_id = req.user.role === 'operator' ? req.user.id : (req.body.operator_id || req.user.id);
    const result = db.prepare(
      `INSERT INTO production_entries
        (order_id, machine_id, operator_id, shift, date, start_counter, end_counter, sequin_used, stopped, stop_reason, quality_note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      order_id,
      machine_id,
      operator_id,
      shift,
      date,
      start,
      end,
      sequin_used ? 1 : 0,
      stopped ? 1 : 0,
      stop_reason || null,
      quality_note || null
    );

    // Move order into in_production if it was 'received'
    db.prepare("UPDATE orders SET status = 'in_production' WHERE id = ? AND status = 'received'").run(order_id);

    res.status(201).json({ id: result.lastInsertRowid, stitches: end - start });
  } catch (err) {
    console.error('[Production] create error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function update(req, res) {
  try {
    const { sequin_used, stopped, stop_reason, quality_note } = req.body;
    const db = getDb();
    const entry = db.prepare('SELECT * FROM production_entries WHERE id = ?').get(req.params.id);
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    db.prepare(
      `UPDATE production_entries SET
        sequin_used = COALESCE(?, sequin_used),
        stopped = COALESCE(?, stopped),
        stop_reason = COALESCE(?, stop_reason),
        quality_note = COALESCE(?, quality_note)
       WHERE id = ?`
    ).run(
      sequin_used != null ? (sequin_used ? 1 : 0) : null,
      stopped != null ? (stopped ? 1 : 0) : null,
      stop_reason,
      quality_note,
      req.params.id
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { list, myEntries, shiftSummary, get, create, update };
