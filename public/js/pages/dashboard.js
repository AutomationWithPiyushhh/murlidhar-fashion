// pages/dashboard.js
'use strict';

const DashboardPage = (() => {
  async function render(container, user) {
    if (user.role === 'operator') {
      await renderOperator(container);
    } else {
      await renderAdmin(container);
    }
  }

  async function renderAdmin(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const data = await API.get('/dashboard');
      container.innerHTML = `
        <div class="page-header"><h1 class="page-heading">Dashboard</h1>
          <small style="color:var(--text-secondary)">${data.date}</small></div>
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-icon">📦</div>
            <div class="stat-value">${data.orders.active}</div>
            <div class="stat-label">Active Orders</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">🧵</div>
            <div class="stat-value">${(data.production.stitches_today || 0).toLocaleString()}</div>
            <div class="stat-label">Stitches Today</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">📅</div>
            <div class="stat-value">${data.attendance.pending_today}</div>
            <div class="stat-label">Attendance Pending</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">🔧</div>
            <div class="stat-value">${data.issues.open}</div>
            <div class="stat-label">Open Issues</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">🧾</div>
            <div class="stat-value">${data.billing.overdue_invoices}</div>
            <div class="stat-label">Overdue Invoices</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">🏭</div>
            <div class="stat-value">${data.machines.active}</div>
            <div class="stat-label">Active Machines</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">✅</div>
            <div class="stat-value">${data.orders.completed}</div>
            <div class="stat-label">Completed Orders</div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">🏖️</div>
            <div class="stat-value">${data.leaves.pending}</div>
            <div class="stat-label">Leave Requests</div>
          </div>
        </div>
      `;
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
            <thead><tr><th>Machine</th><th>Shift</th><th>Stitches</th></tr></thead>
            <tbody>${data.entries.map(e => `
              <tr><td>${e.machine_name}</td><td>${e.shift}</td><td>${e.stitches ? e.stitches.toLocaleString() : 0}</td></tr>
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
