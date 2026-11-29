'use strict';
const { Readable } = require('stream');
const csvParser = require('csv-parser');
const XLSX = require('xlsx');
const { getDb } = require('../db/init');

function parseUploadedRows(file) {
  return new Promise((resolve, reject) => {
    const ext = (file.originalname || '').toLowerCase();
    if (ext.endsWith('.xlsx') || ext.endsWith('.xls')) {
      try {
        const wb = XLSX.read(file.buffer, { type: 'buffer' });
        const sheetName = wb.SheetNames[0];
        if (!sheetName) return resolve([]);
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });
        return resolve(rows);
      } catch (err) {
        return reject(new Error('Invalid Excel file: ' + err.message));
      }
    }

    // Default: CSV
    const rows = [];
    Readable.from(file.buffer)
      .pipe(csvParser({ mapHeaders: ({ header }) => header.trim().toLowerCase() }))
      .on('data', (row) => rows.push(row))
      .on('end', () => resolve(rows))
      .on('error', (err) => reject(err));
  });
}

function normRow(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[String(k).trim().toLowerCase()] = typeof v === 'string' ? v.trim() : v;
  }
  return out;
}

async function importParties(req, res) {
  try {
    if (!req.file) return res.status(400).json({ error: 'CSV or Excel file is required' });
    const rawRows = await parseUploadedRows(req.file);
    const db = getDb();
    let imported = 0;
    let skipped = 0;
    const errors = [];

    rawRows.forEach((raw, idx) => {
      const r = normRow(raw);
      const rowNum = idx + 2;
      if (!r.name) {
        errors.push({ row: rowNum, error: 'Missing required field: name' });
        return;
      }
      const existing = db.prepare('SELECT id FROM parties WHERE LOWER(name) = LOWER(?)').get(r.name);
      if (existing) {
        skipped++;
        return;
      }
      db.prepare(
        'INSERT INTO parties (name, gstin, address, payment_terms_days, is_active) VALUES (?, ?, ?, ?, 1)'
      ).run(r.name, r.gstin || null, r.address || null, parseInt(r.payment_terms_days, 10) || 65);
      imported++;
    });

    res.json({ imported, skipped, errors, message: `Imported ${imported} parties (${skipped} skipped, ${errors.length} errors).` });
  } catch (err) {
    console.error('[Import/Parties] error:', err);
    res.status(400).json({ error: err.message });
  }
}

async function importDesigns(req, res) {
  try {
    if (!req.file) return res.status(400).json({ error: 'CSV or Excel file is required' });
    const rawRows = await parseUploadedRows(req.file);
    const db = getDb();
    let imported = 0;
    let skipped = 0;
    const errors = [];

    rawRows.forEach((raw, idx) => {
      const r = normRow(raw);
      const rowNum = idx + 2;
      const stitchCount = parseInt(r.stitch_count, 10);
      const defaultRate = parseFloat(r.default_rate);
      if (!r.name || Number.isNaN(stitchCount) || Number.isNaN(defaultRate)) {
        errors.push({ row: rowNum, error: 'name, stitch_count, and default_rate are required' });
        return;
      }
      const existing = db.prepare('SELECT id FROM designs WHERE LOWER(name) = LOWER(?)').get(r.name);
      if (existing) {
        skipped++;
        return;
      }
      const hasSequin = ['1', 'true', 'yes'].includes(String(r.has_sequin || '').toLowerCase()) ? 1 : 0;
      const approval = String(r.approval_status || '').toLowerCase() === 'approved' ? 'approved' : 'pending';
      db.prepare(
        `INSERT INTO designs (name, stitch_count, default_rate, has_sequin, approval_status, notes)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(r.name, stitchCount, defaultRate, hasSequin, approval, r.notes || null);
      imported++;
    });

    res.json({ imported, skipped, errors, message: `Imported ${imported} designs (${skipped} skipped, ${errors.length} errors).` });
  } catch (err) {
    console.error('[Import/Designs] error:', err);
    res.status(400).json({ error: err.message });
  }
}

async function importOrders(req, res) {
  try {
    if (!req.file) return res.status(400).json({ error: 'CSV or Excel file is required' });
    const rawRows = await parseUploadedRows(req.file);
    const db = getDb();
    let imported = 0;
    let skipped = 0;
    const errors = [];
    const validStatuses = ['received', 'in_production', 'completed', 'billed', 'paid'];

    rawRows.forEach((raw, idx) => {
      const r = normRow(raw);
      const rowNum = idx + 2;
      const qty = parseInt(r.quantity_pieces, 10);
      const rate = parseFloat(r.rate_per_1000);
      if (!r.party_name || !r.design_name || Number.isNaN(qty) || Number.isNaN(rate)) {
        errors.push({ row: rowNum, error: 'party_name, design_name, quantity_pieces, and rate_per_1000 are required' });
        return;
      }
      const party = db.prepare('SELECT id FROM parties WHERE LOWER(name) = LOWER(?)').get(r.party_name);
      if (!party) {
        errors.push({ row: rowNum, error: `Party not found: ${r.party_name}` });
        return;
      }
      const design = db.prepare('SELECT id FROM designs WHERE LOWER(name) = LOWER(?)').get(r.design_name);
      if (!design) {
        errors.push({ row: rowNum, error: `Design not found: ${r.design_name}` });
        return;
      }
      const status = validStatuses.includes(String(r.status || '').toLowerCase()) ? String(r.status).toLowerCase() : 'received';
      db.prepare(
        `INSERT INTO orders (party_id, design_id, quantity_pieces, than_received, rate_per_1000, thread_charge, due_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        party.id,
        design.id,
        qty,
        parseInt(r.than_received, 10) || 0,
        rate,
        parseFloat(r.thread_charge) || 0,
        r.due_date || null,
        status
      );
      imported++;
    });

    res.json({ imported, skipped, errors, message: `Imported ${imported} orders (${errors.length} errors).` });
  } catch (err) {
    console.error('[Import/Orders] error:', err);
    res.status(400).json({ error: err.message });
  }
}

async function importPayments(req, res) {
  try {
    if (!req.file) return res.status(400).json({ error: 'CSV or Excel file is required' });
    const rawRows = await parseUploadedRows(req.file);
    const db = getDb();
    let imported = 0;
    let skipped = 0;
    const errors = [];

    rawRows.forEach((raw, idx) => {
      const r = normRow(raw);
      const rowNum = idx + 2;
      const amount = parseFloat(r.amount);
      if (!r.invoice_number || Number.isNaN(amount) || amount <= 0 || !r.payment_date) {
        errors.push({ row: rowNum, error: 'invoice_number, amount (> 0), and payment_date are required' });
        return;
      }
      const inv = db.prepare('SELECT id, order_id, total_amount FROM invoices WHERE invoice_number = ?').get(r.invoice_number);
      if (!inv) {
        errors.push({ row: rowNum, error: `Invoice not found: ${r.invoice_number}` });
        return;
      }
      db.prepare('INSERT INTO payments (invoice_id, amount, payment_date, notes) VALUES (?, ?, ?, ?)')
        .run(inv.id, amount, r.payment_date, r.notes || null);

      const paid = db.prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE invoice_id = ?').get(inv.id).total;
      if (paid >= inv.total_amount - 0.01) {
        db.prepare("UPDATE orders SET status = 'paid' WHERE id = ?").run(inv.order_id);
      }
      imported++;
    });

    res.json({ imported, skipped, errors, message: `Imported ${imported} payments (${errors.length} errors).` });
  } catch (err) {
    console.error('[Import/Payments] error:', err);
    res.status(400).json({ error: err.message });
  }
}

module.exports = { importParties, importDesigns, importOrders, importPayments };
