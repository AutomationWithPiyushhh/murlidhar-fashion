// pages/designs.js
'use strict';

const DesignsPage = (() => {
  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const designs = await API.get('/designs');
      const rows = designs.map(d => `
        <tr>
          <td>${d.id}</td>
          <td><strong>${d.name}</strong></td>
          <td>${d.stitch_count.toLocaleString()}</td>
          <td>₹${d.default_rate}/1000</td>
          <td>${d.has_sequin ? '✅' : '—'}</td>
          <td><span class="badge badge-${d.approval_status}">${d.approval_status}</span></td>
        </tr>
      `).join('');
      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">🎨 Designs</h1>
          <button class="btn btn-primary" id="add-design-btn">➕ Add</button>
        </div>
        <div class="card">
          <div class="table-wrap">
            <table>
              <thead><tr><th>#</th><th>Name</th><th>Stitches</th><th>Rate</th><th>Sequin</th><th>Status</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="6" style="text-align:center">No designs found</td></tr>'}</tbody>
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
