// pages/dashboard.js
'use strict';

const DashboardPage = (() => {
  let refreshTimer = null;

  async function render(container, user) {
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }

    if (user.role === 'operator') {
      await renderOperator(container);
    } else {
      await renderOwner(container);
      refreshTimer = setInterval(() => {
        if (window.location.hash === '#/dashboard' || window.location.hash === '') {
          renderOwner(container, true);
        } else {
          clearInterval(refreshTimer);
          refreshTimer = null;
        }
      }, 60000);
    }
  }

  async function renderOwner(container, silent = false) {
    if (!silent) {
      container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    }
    try {
      const data = await API.get('/dashboard/owner');

      const nightCards = (data.night_shift_summary || []).map(m => {
        const badgeClass = m.status === 'running' ? 'badge-approved' : (m.status === 'stopped' ? 'badge-absent' : 'badge-pending');
        return `
          <div class="card" style="margin-bottom:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <strong style="font-size:18px;">${m.machine_name} <small style="color:var(--text-secondary)">(${m.heads}H)</small></strong>
              <span class="badge ${badgeClass}">${m.status.toUpperCase()}</span>
            </div>
            <div>Design: <strong>${m.design_name}</strong></div>
            <div>Stitches: <strong>${(m.stitches || 0).toLocaleString()}</strong></div>
            <div>Operator: ${m.operator_name}</div>
            ${m.stop_reason ? `<div style="color:var(--danger);margin-top:4px;"><small>Stop: ${m.stop_reason}</small></div>` : ''}
          </div>
        `;
      }).join('');

      const issuesRows = (data.issues?.list || []).map(i => `
        <tr>
          <td><strong>${i.machine_name}</strong> (${i.shift})</td>
          <td>${i.operator_name}</td>
          <td><strong>${i.issue_type}</strong>${i.note ? `: ${i.note}` : ''}
            ${i.photo_path ? `<br><a href="${i.photo_path}" target="_blank">View Photo</a>` : ''}
          </td>
          <td><small>${i.created_at}</small></td>
          <td>
            ${i.resolved
              ? '<span class="badge badge-approved">Resolved</span>'
              : `<button class="btn btn-sm btn-primary resolve-issue-btn" data-id="${i.id}">Resolve</button>`}
          </td>
        </tr>
      `).join('');

      const paymentRows = (data.pending_payments || []).map(p => `
        <tr style="${p.is_overdue ? 'background:#ffebee;' : ''}">
          <td><strong>${p.invoice_number}</strong></td>
          <td>${p.party_name}</td>
          <td>₹${Number(p.balance).toLocaleString()}</td>
          <td>${p.due_date} ${p.is_overdue ? '<span class="badge badge-absent">OVERDUE</span>' : ''}</td>
        </tr>
      `).join('');

      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">☀️ Morning Dashboard</h1>
          <small style="color:var(--text-secondary)">${data.date}</small>
        </div>

        <div class="card">
          <div class="card-title">🌙 Night Shift Summary (${data.night_shift_date})</div>
          <div class="stats-grid">
            ${nightCards}
          </div>
        </div>

        <div class="card">
          <div class="card-title">🚨 Issues Raised (${data.issues?.open || 0} open)</div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Machine</th><th>Operator</th><th>Issue / Note</th><th>Time</th><th>Action</th></tr></thead>
              <tbody>${issuesRows || '<tr><td colspan="5" style="text-align:center">No issues reported 🎉</td></tr>'}</tbody>
            </table>
          </div>
        </div>

        <div class="stats-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));">
          <div class="stat-card">
            <div class="stat-icon">👥</div>
            <div class="stat-value">${data.attendance.present} / ${data.attendance.total_staff}</div>
            <div class="stat-label">Present Today (Absent: ${data.attendance.absent})</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">🧵</div>
            <div class="stat-value">${(data.production.stitches_today || 0).toLocaleString()}</div>
            <div class="stat-label">Stitches Today</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">📦</div>
            <div class="stat-value">${data.orders.active}</div>
            <div class="stat-label">Active Orders</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">🧾</div>
            <div class="stat-value">${data.billing.overdue_invoices}</div>
            <div class="stat-label">Overdue Invoices</div>
          </div>
        </div>

        <div class="card">
          <div class="card-title">💳 Pending Payments & Due Dates</div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Invoice</th><th>Party</th><th>Balance</th><th>Due Date</th></tr></thead>
              <tbody>${paymentRows || '<tr><td colspan="4" style="text-align:center">No pending payments</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;

      container.querySelectorAll('.resolve-issue-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          try {
            await API.put(`/issues/${btn.dataset.id}/resolve`, {});
            Toast.show('Issue marked resolved');
            renderOwner(container, true);
          } catch (err) {
            Toast.show(err.message);
          }
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }

  async function renderOperator(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const data = await API.get('/dashboard/operator');
      const entriesHtml = data.entries.length === 0
        ? `<div class="empty-state"><div class="empty-state-icon">📋</div><p>No entries today.</p></div>`
        : `<div class="table-wrap"><table>
            <thead><tr><th>Machine</th><th>Design</th><th>Shift</th><th>Stitches</th></tr></thead>
            <tbody>${data.entries.map(e => `
              <tr><td>${e.machine_name}</td><td>${e.design_name || ('#' + e.order_id)}</td><td>${e.shift}</td><td>${e.stitches ? e.stitches.toLocaleString() : 0}</td></tr>
            `).join('')}</tbody>
           </table></div>`;

      container.innerHTML = `
        <div class="page-header"><h1 class="page-heading">Hello, ${data.operator.name}!</h1>
          <small style="color:var(--text-secondary)">${data.today}</small></div>
        <div class="stats-grid" style="grid-template-columns:repeat(2,1fr)">
          <div class="stat-card">
            <div class="stat-icon">🧵</div>
            <div class="stat-value">${(data.stitches_today || 0).toLocaleString()}</div>
            <div class="stat-label">Stitches Today</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">📋</div>
            <div class="stat-value">${data.entries.length}</div>
            <div class="stat-label">Entries Today</div>
          </div>
        </div>
        <div class="card">
          <div class="card-title">Today's Production</div>
          ${entriesHtml}
        </div>
        <button class="btn btn-primary btn-large btn-full" onclick="window.location.hash='#/production'">
          ➕ New Production Entry
        </button>
      `;
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }

  return { render };
})();
