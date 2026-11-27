'use strict';
const { getDb } = require('../db/init');

function list(req, res) {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT key, value, updated_at FROM settings ORDER BY key').all();
    const map = {};
    for (const r of rows) map[r.key] = r.value;
    res.json(map);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function update(req, res) {
  try {
    const { key } = req.params;
    const { value } = req.body;
    if (value === undefined || value === null) {
      return res.status(400).json({ error: 'value is required' });
    }
    const db = getDb();
    db.prepare(`
      INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `).run(key, String(value));
    res.json({ key, value: String(value) });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { list, update };
