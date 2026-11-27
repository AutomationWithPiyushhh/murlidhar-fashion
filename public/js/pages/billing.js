// pages/billing.js
'use strict';

const BillingPage = (() => {
  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const [challans, invoices] = await Promise.all([
        API.get('/billing/challans'),
        API.get('/billing/invoices'),
      ]);

      const challanRows = challans.map(c => `
        <tr><td>${c.challan_number}</td><td>${c.party_name}</td><td>${c.challan_date}</td>
            <td>${c.than_count}</td><td>${c.pieces_count}</td></tr>
      `).join('');

      const invoiceRows = invoices.map(i => `
        <tr><td>${i.invoice_number}</td><td>${i.party_name}</td><td>${i.invoice_date}</td>
            <td>₹${parseFloat(i.total_amount).toFixed(2)}</td><td>${i.due_date}</td></tr>
      `).join('');

      container.innerHTML = `
        <div class="page-header"><h1 class="page-heading">🧾 Billing</h1></div>
        <div class="card">
          <div class="card-title">Invoices</div>
          <div class="table-wrap"><table>
            <thead><tr><th>Invoice#</th><th>Party</th><th>Date</th><th>Amount</th><th>Due</th></tr></thead>
            <tbody>${invoiceRows || '<tr><td colspan="5" style="text-align:center">No invoices</td></tr>'}</tbody>
          </table></div>
        </div>
        <div class="card">
          <div class="card-title">Challans</div>
          <div class="table-wrap"><table>
            <thead><tr><th>Challan#</th><th>Party</th><th>Date</th><th>Thaan</th><th>Pieces</th></tr></thead>
            <tbody>${challanRows || '<tr><td colspan="5" style="text-align:center">No challans</td></tr>'}</tbody>
          </table></div>
        </div>
      `;
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }
  return { render };
})();
