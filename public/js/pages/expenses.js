// pages/expenses.js
'use strict';

const ExpensesPage = (() => {
  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const expenses = await API.get('/expenses');
      const total = expenses.reduce((sum, e) => sum + e.amount, 0);
      const rows = expenses.map(e => `
        <tr>
          <td>${e.expense_date}</td>
          <td><strong>${e.item}</strong></td>
          <td>${e.supplier || '—'}</td>
          <td>₹${parseFloat(e.amount).toFixed(2)}</td>
          <td>${e.notes || '—'}</td>
          <td><button class="btn btn-danger btn-sm del-exp" data-id="${e.id}">🗑</button></td>
        </tr>
      `).join('');
      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">💰 Expenses</h1>
          <button class="btn btn-primary" id="add-exp-btn">➕ Add</button>
        </div>
        <div class="card" style="display:flex;align-items:center;gap:12px">
          <div style="font-size:14px;color:var(--text-secondary)">Total:</div>
          <div style="font-size:24px;font-weight:800;color:var(--primary)">₹${total.toFixed(2)}</div>
        </div>
        <div class="card">
          <div class="table-wrap"><table>
            <thead><tr><th>Date</th><th>Item</th><th>Supplier</th><th>Amount</th><th>Notes</th><th></th></tr></thead>
            <tbody>${rows || '<tr><td colspan="6" style="text-align:center">No expenses</td></tr>'}</tbody>
          </table></div>
        </div>
      `;
      container.querySelectorAll('.del-exp').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!confirm('Delete this expense?')) return;
          try {
            await API.del(`/expenses/${btn.dataset.id}`);
            Toast.show('Deleted!');
            render(container);
          } catch (err) { Toast.show(err.message); }
        });
      });
      container.querySelector('#add-exp-btn')?.addEventListener('click', () => showAddModal(container));
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }

  function showAddModal(container) {
    const today = new Date().toISOString().slice(0, 10);
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-title">Add Expense <button class="modal-close">✕</button></div>
        <form id="exp-form">
          <div class="form-group"><label>Item</label><input name="item" class="input-large" required placeholder="e.g. Thread, Needle"></div>
          <div class="form-group"><label>Supplier</label><input name="supplier" placeholder="Optional"></div>
          <div class="form-group"><label>Amount (₹)</label><input name="amount" type="number" step="0.01" class="input-large" required min="0"></div>
          <div class="form-group"><label>Date</label><input name="expense_date" type="date" value="${today}" required></div>
          <div class="form-group"><label>Notes</label><textarea name="notes" placeholder="Optional"></textarea></div>
          <div id="exp-err" class="error-msg" style="display:none"></div>
          <button type="submit" class="btn btn-primary btn-large btn-full">Save</button>
        </form>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    modal.querySelector('#exp-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await API.post('/expenses', {
          item: fd.get('item'), supplier: fd.get('supplier'),
          amount: parseFloat(fd.get('amount')),
          expense_date: fd.get('expense_date'),
          notes: fd.get('notes'),
        });
        modal.remove(); Toast.show('Expense added!'); render(container);
      } catch (err) {
        const errEl = modal.querySelector('#exp-err');
        errEl.textContent = err.message; errEl.style.display = 'block';
      }
    });
  }

  return { render };
})();
