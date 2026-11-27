// pages/attendance.js
'use strict';

const AttendancePage = (() => {
  async function render(container) {
    const today = new Date().toISOString().slice(0, 10);
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const data = await API.get(`/attendance/summary?date=${today}`);
      const rows = data.records.map(r => `
        <tr>
          <td><strong>${r.name}</strong></td>
          <td>${r.shift}</td>
          <td><span class="badge badge-${r.status || 'no_response'}">${r.status || 'no_response'}</span></td>
          <td>${r.source || '—'}</td>
        </tr>
      `).join('');
      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">📅 Attendance</h1>
          <div style="display:flex;gap:8px;align-items:center">
            <input type="date" id="att-date" value="${today}" style="padding:8px;border:2px solid var(--border);border-radius:8px">
          </div>
        </div>
        <div class="card">
          <div class="card-title">Date: ${today}</div>
          <div class="table-wrap"><table>
            <thead><tr><th>Name</th><th>Shift</th><th>Status</th><th>Source</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="4" style="text-align:center">No staff records</td></tr>'}</tbody>
          </table></div>
        </div>
      `;
      container.querySelector('#att-date')?.addEventListener('change', async (e) => {
        const d = e.target.value;
        try {
          const newData = await API.get(`/attendance/summary?date=${d}`);
          const newRows = newData.records.map(r => `
            <tr>
              <td><strong>${r.name}</strong></td>
              <td>${r.shift}</td>
              <td><span class="badge badge-${r.status || 'no_response'}">${r.status || 'no_response'}</span></td>
              <td>${r.source || '—'}</td>
            </tr>
          `).join('');
          container.querySelector('.card-title').textContent = `Date: ${d}`;
          container.querySelector('tbody').innerHTML = newRows || '<tr><td colspan="4" style="text-align:center">No records</td></tr>';
        } catch (err) {
          Toast.show(err.message);
        }
      });
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }
  return { render };
})();
