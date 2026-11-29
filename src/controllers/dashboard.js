'use strict';
const { getDb } = require('../db/init');

function getDashboard(req, res) {
  try {
    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);
    const yesterdayDate = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

    // Determine which night shift date to show: yesterday if today has no night entries yet
    const latestNightRow = db.prepare(
      "SELECT date FROM production_entries WHERE shift = 'night' AND date IN (?, ?) ORDER BY date DESC LIMIT 1"
    ).get(today, yesterdayDate);
    const nightShiftDate = latestNightRow ? latestNightRow.date : yesterdayDate;

    // 1. Night shift summary per machine
    const machines = db.prepare('SELECT id, name, heads, has_sequin FROM machines WHERE is_active = 1 ORDER BY name').all();
    const nightEntries = db.prepare(`
      SELECT pe.*, d.name AS design_name, u.name AS operator_name
      FROM production_entries pe
      JOIN orders o ON o.id = pe.order_id
      JOIN designs d ON d.id = o.design_id
      JOIN users u ON u.id = pe.operator_id
      WHERE pe.shift = 'night' AND pe.date = ?
      ORDER BY pe.created_at DESC
    `).all(nightShiftDate);

    const openIssues = db.prepare(`
      SELECT i.*, m.name AS machine_name, u.name AS operator_name
      FROM issues i
      JOIN machines m ON m.id = i.machine_id
      JOIN users u ON u.id = i.operator_id
      WHERE i.resolved = 0
      ORDER BY i.created_at DESC
    `).all();

    const nightShiftSummary = machines.map((m) => {
      const mEntries = nightEntries.filter((e) => e.machine_id === m.id);
      const totalStitches = mEntries.reduce((sum, e) => sum + (e.stitches || 0), 0);
      const latest = mEntries[0] || null;
      const mOpenIssue = openIssues.find((i) => i.machine_id === m.id && i.shift === 'night');
      let status = 'idle';
      if ((latest && latest.stopped) || mOpenIssue) {
        status = 'stopped';
      } else if (mEntries.length > 0) {
        status = 'running';
      }
      return {
        machine_id: m.id,
        machine_name: m.name,
        heads: m.heads,
        design_name: latest ? latest.design_name : '—',
        operator_name: latest ? latest.operator_name : '—',
        stitches: totalStitches,
        status,
        stop_reason: latest?.stop_reason || mOpenIssue?.note || null,
      };
    });

    // 2. Issues raised (night shift + any open issues)
    const nightIssues = db.prepare(`
      SELECT i.*, m.name AS machine_name, u.name AS operator_name
      FROM issues i
      JOIN machines m ON m.id = i.machine_id
      JOIN users u ON u.id = i.operator_id
      WHERE i.resolved = 0 OR (i.shift = 'night' AND i.date = ?)
      ORDER BY i.resolved ASC, i.created_at DESC
      LIMIT 20
    `).all(nightShiftDate);

    // 3. Pending payments & due dates
    const pendingPayments = db.prepare(`
      SELECT i.id, i.invoice_number, i.invoice_date, i.due_date, i.total_amount,
             p.name AS party_name,
             COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.invoice_id = i.id), 0) AS paid_amount
      FROM invoices i
      JOIN orders o ON o.id = i.order_id
      JOIN parties p ON p.id = o.party_id
      GROUP BY i.id
      HAVING (i.total_amount - paid_amount) > 0.01
      ORDER BY i.due_date ASC
    `).all().map((inv) => {
      const balance = Number((inv.total_amount - inv.paid_amount).toFixed(2));
      return {
        ...inv,
        balance,
        is_overdue: inv.due_date < today,
      };
    });

    // 4. Today's attendance count
    const totalStaff = db.prepare("SELECT COUNT(*) AS count FROM staff WHERE is_active = 1 AND LOWER(role) != 'owner'").get().count;
    const presentToday = db.prepare("SELECT COUNT(*) AS count FROM attendance WHERE date = ? AND status = 'present'").get(today).count;
    const absentToday = db.prepare("SELECT COUNT(*) AS count FROM attendance WHERE date = ? AND status = 'absent'").get(today).count;
    const noResponseToday = db.prepare("SELECT COUNT(*) AS count FROM attendance WHERE date = ? AND status = 'no_response'").get(today).count;

    // Summary stats
    const ordersActive = db.prepare("SELECT COUNT(*) AS count FROM orders WHERE status IN ('received','in_production')").get().count;
    const ordersCompleted = db.prepare("SELECT COUNT(*) AS count FROM orders WHERE status = 'completed'").get().count;
    const stitchesToday = db.prepare('SELECT COALESCE(SUM(stitches), 0) AS total FROM production_entries WHERE date = ?').get(today).total;
    const pendingLeaves = db.prepare("SELECT COUNT(*) AS count FROM leave_requests WHERE status = 'pending'").get().count;

    res.json({
      date: today,
      night_shift_date: nightShiftDate,
      night_shift_summary: nightShiftSummary,
      issues: {
        open: openIssues.length,
        list: nightIssues,
      },
      pending_payments: pendingPayments,
      attendance: {
        total_staff: totalStaff,
        present: presentToday,
        absent: absentToday,
        no_response: noResponseToday,
        pending_today: Math.max(0, totalStaff - presentToday - absentToday - noResponseToday),
      },
      orders: { active: ordersActive, completed: ordersCompleted },
      production: { stitches_today: stitchesToday },
      billing: { overdue_invoices: pendingPayments.filter((p) => p.is_overdue).length },
      machines: { active: machines.length },
      leaves: { pending: pendingLeaves },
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

    const todayEntries = db.prepare(`
      SELECT pe.*, m.name AS machine_name, o.id AS order_ref, d.name AS design_name
      FROM production_entries pe
      JOIN machines m ON m.id = pe.machine_id
      JOIN orders o ON o.id = pe.order_id
      JOIN designs d ON d.id = o.design_id
      WHERE pe.operator_id = ? AND pe.date = ?
      ORDER BY pe.created_at DESC
    `).all(operatorId, today);

    const totalToday = db.prepare(
      'SELECT COALESCE(SUM(stitches), 0) AS total FROM production_entries WHERE operator_id = ? AND date = ?'
    ).get(operatorId, today);

    const myOpenOrders = db.prepare(`
      SELECT DISTINCT o.id, o.status, d.name AS design_name
      FROM orders o JOIN designs d ON d.id = o.design_id
      WHERE o.status IN ('received','in_production') LIMIT 5
    `).all();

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
