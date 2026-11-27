'use strict';
const PDFDocument = require('pdfkit');
const { getDb } = require('../db/init');

function _nextNumber(db, prefix, table, field) {
  const year = new Date().getFullYear();
  const like = `${prefix}-${year}-%`;
  const last = db.prepare(`SELECT ${field} FROM ${table} WHERE ${field} LIKE ? ORDER BY id DESC LIMIT 1`).get(like);
  let seq = 1;
  if (last) {
    const parts = last[field].split('-');
    seq = parseInt(parts[parts.length - 1], 10) + 1;
  }
  return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
}

function _getSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = {};
  for (const r of rows) map[r.key] = r.value;
  return map;
}

function _amountInWords(num) {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function twoDigits(n) {
    if (n < 20) return ones[n];
    return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
  }
  function threeDigits(n) {
    if (n >= 100) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + twoDigits(n % 100) : '');
    return twoDigits(n);
  }
  const rupees = Math.floor(num);
  const paise = Math.round((num - rupees) * 100);
  if (rupees === 0 && paise === 0) return 'Zero Rupees Only';

  let words = '';
  let n = rupees;
  if (n >= 10000000) { words += threeDigits(Math.floor(n / 10000000)) + ' Crore '; n %= 10000000; }
  if (n >= 100000)   { words += twoDigits(Math.floor(n / 100000)) + ' Lakh '; n %= 100000; }
  if (n >= 1000)     { words += twoDigits(Math.floor(n / 1000)) + ' Thousand '; n %= 1000; }
  if (n > 0)         { words += threeDigits(n); }
  words = (words.trim() || 'Zero') + ' Rupees';
  if (paise > 0) words += ' and ' + twoDigits(paise) + ' Paise';
  return words + ' Only';
}

function listChallans(req, res) {
  try {
    const db = getDb();
    const rows = db.prepare(`
      SELECT c.*, o.id AS order_id, p.name AS party_name, d.name AS design_name
      FROM challans c
      JOIN orders o ON o.id = c.order_id
      JOIN parties p ON p.id = o.party_id
      JOIN designs d ON d.id = o.design_id
      ORDER BY c.challan_date DESC, c.id DESC
    `).all();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function getChallan(req, res) {
  try {
    const db = getDb();
    const row = db.prepare(`
      SELECT c.*, o.quantity_pieces, o.than_received, p.name AS party_name, p.gstin, p.address, d.name AS design_name
      FROM challans c
      JOIN orders o ON o.id = c.order_id
      JOIN parties p ON p.id = o.party_id
      JOIN designs d ON d.id = o.design_id
      WHERE c.id = ?
    `).get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Challan not found' });
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function createChallan(req, res) {
  try {
    const { order_id, challan_date, than_count, pieces_count } = req.body;
    if (!order_id || !challan_date) {
      return res.status(400).json({ error: 'order_id and challan_date are required' });
    }
    const db = getDb();
    const order = db.prepare('SELECT id, than_received, quantity_pieces FROM orders WHERE id = ?').get(order_id);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const challan_number = _nextNumber(db, 'CH', 'challans', 'challan_number');
    const result = db.prepare(
      `INSERT INTO challans (order_id, challan_number, challan_date, than_count, pieces_count)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      order_id,
      challan_number,
      challan_date,
      than_count != null ? Number(than_count) : order.than_received,
      pieces_count != null ? Number(pieces_count) : order.quantity_pieces
    );
    res.status(201).json({ id: result.lastInsertRowid, challan_number });
  } catch (err) {
    console.error('[Billing] createChallan error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function challanPdf(req, res) {
  try {
    const db = getDb();
    const ch = db.prepare(`
      SELECT c.*, o.id AS order_ref, p.name AS party_name, p.gstin AS party_gstin, p.address AS party_address,
             d.name AS design_name
      FROM challans c
      JOIN orders o ON o.id = c.order_id
      JOIN parties p ON p.id = o.party_id
      JOIN designs d ON d.id = o.design_id
      WHERE c.id = ?
    `).get(req.params.id);
    if (!ch) return res.status(404).json({ error: 'Challan not found' });

    const settings = _getSettings(db);
    const factoryName = settings.factory_name || 'Murlidhar Fashion';
    const factoryAddress = settings.factory_address || 'Surat, Gujarat';
    const factoryGstin = settings.factory_gstin || 'N/A';

    const doc = new PDFDocument({ size: 'A4', margin: 45 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${ch.challan_number}.pdf"`);
    doc.pipe(res);

    // Header
    doc.fontSize(20).font('Helvetica-Bold').text(factoryName, { align: 'center' });
    doc.fontSize(10).font('Helvetica').text(factoryAddress, { align: 'center' });
    if (factoryGstin && factoryGstin !== 'N/A') {
      doc.text(`GSTIN: ${factoryGstin}`, { align: 'center' });
    }
    doc.moveDown(0.6);
    doc.fontSize(14).font('Helvetica-Bold').text('JOB-WORK DELIVERY CHALLAN', { align: 'center' });
    doc.moveDown(0.8);

    // Meta
    doc.fontSize(10).font('Helvetica-Bold').text(`Challan No: `, { continued: true })
       .font('Helvetica').text(ch.challan_number);
    doc.font('Helvetica-Bold').text(`Challan Date: `, { continued: true })
       .font('Helvetica').text(ch.challan_date);
    doc.font('Helvetica-Bold').text(`Order Ref: `, { continued: true })
       .font('Helvetica').text(`#${ch.order_ref}`);
    doc.moveDown(0.8);

    // Party box
    doc.rect(45, doc.y, 505, 65).stroke();
    const boxY = doc.y + 8;
    doc.fontSize(10).font('Helvetica-Bold').text('To Party:', 55, boxY);
    doc.font('Helvetica').text(ch.party_name, 55, boxY + 15);
    doc.text(ch.party_address || '', 55, boxY + 29);
    doc.text(`GSTIN: ${ch.party_gstin || '—'}`, 55, boxY + 43);
    doc.y = boxY + 70;

    // Table header
    const tY = doc.y + 10;
    doc.rect(45, tY, 505, 24).fillAndStroke('#e8eaf6', '#333333');
    doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10);
    doc.text('Sr', 55, tY + 7, { width: 30 });
    doc.text('Description / Design', 90, tY + 7, { width: 240 });
    doc.text('Than', 350, tY + 7, { width: 70, align: 'right' });
    doc.text('Pieces', 440, tY + 7, { width: 95, align: 'right' });

    // Table row
    const rY = tY + 24;
    doc.rect(45, rY, 505, 32).stroke();
    doc.font('Helvetica').fontSize(10);
    doc.text('1', 55, rY + 10, { width: 30 });
    doc.text(`Embroidery Job-Work — ${ch.design_name}`, 90, rY + 10, { width: 240 });
    doc.text(String(ch.than_count), 350, rY + 10, { width: 70, align: 'right' });
    doc.text(String(ch.pieces_count), 440, rY + 10, { width: 95, align: 'right' });

    doc.y = rY + 60;
    doc.fontSize(9).text('Note: Goods sent on job-work basis only. Fabric is not returned separately.', 45);

    // Signatures
    const sigY = doc.y + 60;
    doc.fontSize(10).font('Helvetica-Bold');
    doc.text('Receiver Signature', 55, sigY);
    doc.text(`For ${factoryName}`, 380, sigY, { width: 170, align: 'right' });
    doc.font('Helvetica').text('Authorized Signatory', 380, sigY + 35, { width: 170, align: 'right' });

    doc.end();
  } catch (err) {
    console.error('[Billing] challanPdf error:', err);
    res.status(500).json({ error: 'Failed to generate challan PDF' });
  }
}

function listInvoices(req, res) {
  try {
    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);
    const rows = db.prepare(`
      SELECT i.*, p.name AS party_name, o.id AS order_ref, d.name AS design_name,
             COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.invoice_id = i.id), 0) AS paid_amount
      FROM invoices i
      JOIN orders o ON o.id = i.order_id
      JOIN parties p ON p.id = o.party_id
      JOIN designs d ON d.id = o.design_id
      ORDER BY i.invoice_date DESC, i.id DESC
    `).all().map((inv) => {
      const balance = Number((inv.total_amount - inv.paid_amount).toFixed(2));
      return { ...inv, balance, is_overdue: balance > 0.01 && inv.due_date < today };
    });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function getInvoice(req, res) {
  try {
    const db = getDb();
    const inv = db.prepare(`
      SELECT i.*, p.name AS party_name, p.gstin, p.address, p.payment_terms_days,
             d.name AS design_name, o.rate_per_1000, o.quantity_pieces
      FROM invoices i
      JOIN orders o ON o.id = i.order_id
      JOIN parties p ON p.id = o.party_id
      JOIN designs d ON d.id = o.design_id
      WHERE i.id = ?
    `).get(req.params.id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });
    res.json(inv);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

function createInvoice(req, res) {
  try {
    const { order_id, challan_id, invoice_date, total_stitches, thread_charge, due_date: customDueDate } = req.body;
    if (!order_id || !invoice_date) {
      return res.status(400).json({ error: 'order_id and invoice_date are required' });
    }
    const db = getDb();

    const order = db.prepare(
      `SELECT o.*, p.payment_terms_days FROM orders o JOIN parties p ON p.id = o.party_id WHERE o.id = ?`
    ).get(order_id);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    // If total_stitches not supplied, auto-sum from production_entries
    let stitches = total_stitches != null ? Number(total_stitches) : null;
    if (stitches == null || Number.isNaN(stitches)) {
      const sumRow = db.prepare('SELECT COALESCE(SUM(stitches), 0) AS total FROM production_entries WHERE order_id = ?').get(order_id);
      stitches = sumRow.total;
    }

    const stitch_amount = Number(((stitches / 1000) * order.rate_per_1000).toFixed(2));
    const tc = thread_charge != null ? Number(thread_charge) : Number(order.thread_charge || 0);
    const subtotal = Number((stitch_amount + tc).toFixed(2));
    const gst_amount = Number((subtotal * 0.05).toFixed(2));
    const total_amount = Number((subtotal + gst_amount).toFixed(2));

    let due_date = customDueDate;
    if (!due_date) {
      const due_days = order.payment_terms_days || 65;
      const invDate = new Date(invoice_date);
      invDate.setDate(invDate.getDate() + due_days);
      due_date = invDate.toISOString().slice(0, 10);
    }

    const invoice_number = _nextNumber(db, 'INV', 'invoices', 'invoice_number');

    const result = db.prepare(
      `INSERT INTO invoices (order_id, challan_id, invoice_number, invoice_date, total_stitches,
        stitch_amount, thread_charge, subtotal, gst_amount, total_amount, due_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(order_id, challan_id || null, invoice_number, invoice_date, stitches,
      stitch_amount, tc, subtotal, gst_amount, total_amount, due_date);

    db.prepare("UPDATE orders SET status = 'billed' WHERE id = ?").run(order_id);

    res.status(201).json({
      id: result.lastInsertRowid,
      invoice_number,
      total_stitches: stitches,
      stitch_amount,
      thread_charge: tc,
      subtotal,
      gst_amount,
      total_amount,
      due_date,
    });
  } catch (err) {
    console.error('[Billing] createInvoice error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function invoicePdf(req, res) {
  try {
    const db = getDb();
    const inv = db.prepare(`
      SELECT i.*, p.name AS party_name, p.gstin AS party_gstin, p.address AS party_address,
             o.rate_per_1000, o.quantity_pieces, d.name AS design_name,
             c.challan_number
      FROM invoices i
      JOIN orders o ON o.id = i.order_id
      JOIN parties p ON p.id = o.party_id
      JOIN designs d ON d.id = o.design_id
      LEFT JOIN challans c ON c.id = i.challan_id
      WHERE i.id = ?
    `).get(req.params.id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });

    const settings = _getSettings(db);
    const factoryName = settings.factory_name || 'Murlidhar Fashion';
    const factoryAddress = settings.factory_address || 'Surat, Gujarat';
    const factoryGstin = settings.factory_gstin || '—';
    const hsnCode = settings.hsn_code || '9988';

    const cgst = Number((inv.gst_amount / 2).toFixed(2));
    const sgst = Number((inv.gst_amount - cgst).toFixed(2));

    const doc = new PDFDocument({ size: 'A4', margin: 45 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${inv.invoice_number}.pdf"`);
    doc.pipe(res);

    // Header
    doc.fontSize(20).font('Helvetica-Bold').text(factoryName, { align: 'center' });
    doc.fontSize(10).font('Helvetica').text(factoryAddress, { align: 'center' });
    doc.text(`GSTIN: ${factoryGstin}   |   State: Gujarat (24)`, { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(14).font('Helvetica-Bold').text('TAX INVOICE (JOB-WORK)', { align: 'center' });
    doc.moveDown(0.7);

    // Invoice meta + Party box
    const topY = doc.y;
    doc.rect(45, topY, 260, 78).stroke();
    doc.rect(315, topY, 235, 78).stroke();

    doc.fontSize(9.5).font('Helvetica-Bold').text('Bill To:', 53, topY + 7);
    doc.font('Helvetica').text(inv.party_name, 53, topY + 21, { width: 245 });
    doc.text(inv.party_address || '', 53, topY + 35, { width: 245 });
    doc.text(`GSTIN: ${inv.party_gstin || '—'}`, 53, topY + 59);

    doc.font('Helvetica-Bold').text('Invoice No:', 323, topY + 7, { continued: true }).font('Helvetica').text(` ${inv.invoice_number}`);
    doc.font('Helvetica-Bold').text('Invoice Date:', 323, topY + 22, { continued: true }).font('Helvetica').text(` ${inv.invoice_date}`);
    doc.font('Helvetica-Bold').text('Due Date:', 323, topY + 37, { continued: true }).font('Helvetica').text(` ${inv.due_date}`);
    doc.font('Helvetica-Bold').text('Challan / Order:', 323, topY + 52, { continued: true }).font('Helvetica').text(` ${inv.challan_number || ('Order #' + inv.order_id)}`);

    // Line items table
    const tY = topY + 95;
    doc.rect(45, tY, 505, 24).fillAndStroke('#e8eaf6', '#333333');
    doc.fillColor('#000000').font('Helvetica-Bold').fontSize(9.5);
    doc.text('Particulars', 53, tY + 7, { width: 210 });
    doc.text('HSN', 265, tY + 7, { width: 45, align: 'center' });
    doc.text('Qty / Stitches', 315, tY + 7, { width: 85, align: 'right' });
    doc.text('Rate', 405, tY + 7, { width: 55, align: 'right' });
    doc.text('Amount (Rs)', 465, tY + 7, { width: 78, align: 'right' });

    // Row 1: Job-work stitches
    const r1Y = tY + 24;
    doc.rect(45, r1Y, 505, 28).stroke();
    doc.font('Helvetica').fontSize(9.5);
    doc.text(`Embroidery Job-Work (${inv.design_name}, ${inv.quantity_pieces} pcs)`, 53, r1Y + 8, { width: 210 });
    doc.text(hsnCode, 265, r1Y + 8, { width: 45, align: 'center' });
    doc.text(`${Number(inv.total_stitches).toLocaleString()} st`, 315, r1Y + 8, { width: 85, align: 'right' });
    doc.text(`${Number(inv.rate_per_1000).toFixed(2)}/1k`, 405, r1Y + 8, { width: 55, align: 'right' });
    doc.text(Number(inv.stitch_amount).toFixed(2), 465, r1Y + 8, { width: 78, align: 'right' });

    // Row 2: Thread charges
    const r2Y = r1Y + 28;
    doc.rect(45, r2Y, 505, 26).stroke();
    doc.text('Thread Charges', 53, r2Y + 8, { width: 210 });
    doc.text(hsnCode, 265, r2Y + 8, { width: 45, align: 'center' });
    doc.text('—', 315, r2Y + 8, { width: 85, align: 'right' });
    doc.text('—', 405, r2Y + 8, { width: 55, align: 'right' });
    doc.text(Number(inv.thread_charge).toFixed(2), 465, r2Y + 8, { width: 78, align: 'right' });

    // Totals box
    const sumY = r2Y + 34;
    doc.font('Helvetica').fontSize(10);
    doc.text('Subtotal:', 350, sumY, { width: 110, align: 'right' });
    doc.text(`Rs. ${Number(inv.subtotal).toFixed(2)}`, 465, sumY, { width: 78, align: 'right' });

    doc.text('CGST (2.5%):', 350, sumY + 18, { width: 110, align: 'right' });
    doc.text(`Rs. ${cgst.toFixed(2)}`, 465, sumY + 18, { width: 78, align: 'right' });

    doc.text('SGST (2.5%):', 350, sumY + 36, { width: 110, align: 'right' });
    doc.text(`Rs. ${sgst.toFixed(2)}`, 465, sumY + 36, { width: 78, align: 'right' });

    doc.moveTo(350, sumY + 54).lineTo(550, sumY + 54).stroke();
    doc.font('Helvetica-Bold').fontSize(11);
    doc.text('Grand Total:', 350, sumY + 60, { width: 110, align: 'right' });
    doc.text(`Rs. ${Number(inv.total_amount).toFixed(2)}`, 465, sumY + 60, { width: 78, align: 'right' });

    // Amount in words
    doc.font('Helvetica-Bold').fontSize(9.5).text('Amount in Words:', 45, sumY + 95);
    doc.font('Helvetica').text(_amountInWords(Number(inv.total_amount)), 45, sumY + 110);

    // Signatory
    const sigY = sumY + 165;
    doc.font('Helvetica-Bold').fontSize(10);
    doc.text(`For ${factoryName}`, 360, sigY, { width: 190, align: 'right' });
    doc.font('Helvetica').text('Authorized Signatory', 360, sigY + 40, { width: 190, align: 'right' });

    doc.end();
  } catch (err) {
    console.error('[Billing] invoicePdf error:', err);
    res.status(500).json({ error: 'Failed to generate invoice PDF' });
  }
}

module.exports = {
  listChallans,
  getChallan,
  createChallan,
  challanPdf,
  listInvoices,
  getInvoice,
  createInvoice,
  invoicePdf,
};
