// pages/payments.js
'use strict';

const PaymentsPage = (() => {
  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const [outstanding, payments] = await Promise.all([
        API.get('/payments/outstanding'),
        API.get('/payments'),
      ]);

      const outstandingRows = outstanding.map(inv => `
        <tr style="${inv.is_overdue ? 'background:#ffebee;' : ''}">
          <td><strong>${inv.invoice_number}</strong></td>
          <td>${inv.party_name}</td>
          <td>₹${Number(inv.total_amount).toFixed(2)}</td>
          <td>₹${Number(inv.paid_amount).toFixed(2)}</td>
          <td><strong>₹${Number(inv.balance).toFixed(2)}</strong></td>
          <td>${inv.due_date} ${inv.is_overdue ? '<span class="badge badge-absent">OVERDUE</span>' : ''}</td>
          <td>
            <button class="btn btn-sm btn-primary pay-inv-btn" data-id="${inv.id}" data-num="${inv.invoice_number}" data-bal="${inv.balance}">
              Record Payment
            </button>
          </td>
        </tr>
      `).join('');

      const rows = payments.map(p => `
        <tr>
          <td>${p.payment_date}</td>
          <td>${p.invoice_number}</td>
          <td><strong>₹${parseFloat(p.amount).toFixed(2)}</strong></td>
          <td>${p.notes || '—'}</td>
        </tr>
      `).join('');

      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">💳 Payments</h1>
          ${outstanding.length ? `<button class="btn btn-primary" id="add-payment-btn">➕ Record Payment</button>` : ''}
        </div>

        <div class="card">
          <div class="card-title">Outstanding Invoices</div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Invoice#</th><th>Party</th><th>Total</th><th>Paid</th><th>Balance</th><th>Due Date</th><th>Action</th></tr></thead>
              <tbody>${outstandingRows || '<tr><td colspan="7" style="text-align:center">All invoices paid 🎉</td></tr>'}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-title">Payment History</div>
          <div class="table-wrap"><table>
            <thead><tr><th>Date</th><th>Invoice</th><th>Amount</th><th>Notes</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="4" style="text-align:center">No payments recorded</td></tr>'}</tbody>
          </table></div>
        </div>
      `;

      document.getElementById('add-payment-btn')?.addEventListener('click', () => {
        showPaymentModal(outstanding, null, () => render(container));
      });
      container.querySelectorAll('.pay-inv-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          showPaymentModal(outstanding, btn.dataset.id, () => render(container));
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }

  function showPaymentModal(outstanding, preselectId, onSaved) {
    const today = new Date().toISOString().slice(0, 10);
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    const selected = outstanding.find(i => String(i.id) === String(preselectId)) || outstanding[0];
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-title">Record Payment <button class="modal-close">✕</button></div>
        <form id="payment-form">
          <div class="form-group">
            <label>Invoice</label>
            <select name="invoice_id" id="pay-inv-select" class="input-large" required>
              ${outstanding.map(i => `<option value="${i.id}" data-bal="${i.balance}" ${selected && i.id === selected.id ? 'selected' : ''}>${i.invoice_number} — ${i.party_name} (Bal: ₹${Number(i.balance).toFixed(2)})</option>`).join('')}
            </select>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Amount Received (₹)</label>
              <input class="input-large" type="number" step="0.01" min="0.01" name="amount" id="pay-amount" required value="${selected ? selected.balance : ''}">
            </div>
            <div class="form-group">
              <label>Payment Date</label>
              <input class="input-large" type="date" name="payment_date" required value="${today}">
            </div>
          </div>
          <div class="form-group">
            <label>Notes (NEFT / Cheque / Ref)</label>
            <input class="input-large" type="text" name="notes" placeholder="Optional reference">
          </div>
          <div id="pay-err" class="error-msg" style="display:none"></div>
          <button type="submit" class="btn btn-primary btn-large btn-full">Save Payment</button>
        </form>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
    modal.querySelector('#pay-inv-select')?.addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      if (opt && opt.dataset.bal) modal.querySelector('#pay-amount').value = opt.dataset.bal;
    });
    modal.querySelector('#payment-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await API.post('/payments', {
          invoice_id: parseInt(fd.get('invoice_id'), 10),
          amount: parseFloat(fd.get('amount')),
          payment_date: fd.get('payment_date'),
          notes: fd.get('notes') || null,
        });
        modal.remove();
        Toast.show(res.fully_paid ? 'Payment saved! Invoice fully paid.' : `Payment saved! Remaining: ₹${res.balance}`);
        onSaved();
      } catch (err) {
        const errEl = modal.querySelector('#pay-err');
        errEl.textContent = err.message;
        errEl.style.display = 'block';
      }
    });
  }

  return { render };
})();
