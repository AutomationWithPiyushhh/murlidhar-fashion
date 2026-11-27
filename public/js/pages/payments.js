// pages/payments.js
'use strict';

const PaymentsPage = (() => {
  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const payments = await API.get('/payments');
      const rows = payments.map(p => `
        <tr>
          <td>${p.payment_date}</td>
          <td>${p.invoice_number}</td>
          <td>₹${parseFloat(p.amount).toFixed(2)}</td>
          <td>${p.notes || '—'}</td>
        </tr>
      `).join('');
      container.innerHTML = `
        <div class="page-header"><h1 class="page-heading">💳 Payments</h1></div>
        <div class="card">
          <div class="table-wrap"><table>
            <thead><tr><th>Date</th><th>Invoice</th><th>Amount</th><th>Notes</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="4" style="text-align:center">No payments recorded</td></tr>'}</tbody>
          </table></div>
        </div>
      `;
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }
  return { render };
})();
