// pages/parties.js
'use strict';

const PartiesPage = (() => {
  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const parties = await API.get('/parties');
      const rows = parties.map(p => `
        <tr>
          <td>${p.id}</td>
          <td><strong>${p.name}</strong></td>
          <td>${p.gstin || '—'}</td>
          <td>${p.payment_terms_days} days</td>
          <td><span class="badge ${p.is_active ? 'badge-approved' : 'badge-absent'}">${p.is_active ? 'Active' : 'Inactive'}</span></td>
        </tr>
      `).join('');
      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">🏢 Parties</h1>
          <button class="btn btn-primary" id="add-party-btn">➕ Add</button>
        </div>
        <div class="card">
          <div class="table-wrap">
            <table>
              <thead><tr><th>#</th><th>Name</th><th>GSTIN</th><th>Payment Terms</th><th>Status</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="5" style="text-align:center">No parties found</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }
  return { render };
})();
