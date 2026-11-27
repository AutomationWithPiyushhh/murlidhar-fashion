// pages/orders.js
'use strict';

const OrdersPage = (() => {
  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const orders = await API.get('/orders');
      const rows = orders.map(o => `
        <tr>
          <td>${o.id}</td>
          <td>${o.party_name}</td>
          <td>${o.design_name}</td>
          <td>${o.quantity_pieces}</td>
          <td>₹${o.rate_per_1000}/1000</td>
          <td><span class="badge badge-${o.status}">${o.status}</span></td>
          <td>${o.due_date || '—'}</td>
        </tr>
      `).join('');
      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">📦 Orders</h1>
          <button class="btn btn-primary" id="add-order-btn">➕ New Order</button>
        </div>
        <div class="card">
          <div class="table-wrap">
            <table>
              <thead><tr><th>#</th><th>Party</th><th>Design</th><th>Qty</th><th>Rate</th><th>Status</th><th>Due</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="7" style="text-align:center">No orders found</td></tr>'}</tbody>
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
