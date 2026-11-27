'use strict';
const { getDb } = require('../db/init');

function getDashboard(req, res) {
  try {
    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);

    const ordersActive = db.prepare(
      "SELECT COUNT(*) AS count FROM orders WHERE status IN ('received','in_production')"
    ).get();

    const ordersCompleted = db.prepare(
      "SELECT COUNT(*) AS count FROM orders WHERE status = 'completed'"
    ).get();

    const stitchesToday = db.prepare(
      'SELECT COALESCE(SUM(stitches), 0) AS total FROM production_entries WHERE date = ?'
    ).get(today);

    const pendingAttendance = db.prepare(
      `SELECT COUNT(*) AS count FROM staff s
       WHERE s.is_active = 1
       AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.staff_id = s.id AND a.date = ? AND a.shift = s.shift)`
    ).get(today);

    const openIssues = db.prepare(
      'SELECT COUNT(*) AS count FROM issues WHERE resolved = 0'
    ).get();

    const overdueInvoices = db.prepare(
      `SELECT COUNT(*) AS count FROM invoices i
       WHERE i.due_date < date('now')
       AND i.id NOT IN (
         SELECT DISTINCT invoice_id FROM payments p2
         JOIN invoices i2 ON i2.id = p2.invoice_id
         GROUP BY p2.invoice_id
         HAVING SUM(p2.amount) >= i2.total_amount
       )`
    ).get();

    const machinesActive = db.prepare('SELECT COUNT(*) AS count FROM machines WHERE is_active = 1').get();
    const pendingLeaves = db.prepare("SELECT COUNT(*) AS count FROM leave_requests WHERE status = 'pending'").get();

    res.json({
      orders: {
        active: ordersActive.count,
        completed: ordersCompleted.count,
      },
      production: {
        stitches_today: stitchesToday.total,
      },
      attendance: {
        pending_today: pendingAttendance.count,
      },
      issues: {
        open: openIssues.count,
      },
      billing: {
        overdue_invoices: overdueInvoices.count,
      },
      machines: {
        active: machinesActive.count,
      },
      leaves: {
        pending: pendingLeaves.count,
      },
      date: today,
    });
  } catch (err) {
    console.error('[Dashboard] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function getOperatorDashboard(req, res) {
  try {
    const db = getDb();
    const operatorId = req.user.id;
    const today = new Date().toISOString().slice(0, 10);

    const todayEntries = db.prepare(
      `SELECT pe.*, m.name AS machine_name, o.id AS order_ref
       FROM production_entries pe
       JOIN machines m ON m.id = pe.machine_id
       JOIN orders o ON o.id = pe.order_id
       WHERE pe.operator_id = ? AND pe.date = ?
       ORDER BY pe.created_at DESC`
    ).all(operatorId, today);

    const totalToday = db.prepare(
      'SELECT COALESCE(SUM(stitches), 0) AS total FROM production_entries WHERE operator_id = ? AND date = ?'
    ).get(operatorId, today);

    const myOpenOrders = db.prepare(
      `SELECT DISTINCT o.id, o.status, d.name AS design_name
       FROM orders o JOIN designs d ON d.id = o.design_id
       WHERE o.status IN ('in_production') LIMIT 5`
    ).all();

    res.json({
      today,
      entries: todayEntries,
      stitches_today: totalToday.total,
      open_orders: myOpenOrders,
      operator: { id: req.user.id, name: req.user.name },
    });
  } catch (err) {
    console.error('[Dashboard/operator] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { getDashboard, getOperatorDashboard };
