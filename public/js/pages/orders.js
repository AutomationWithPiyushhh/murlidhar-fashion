// pages/orders.js
'use strict';

const OrdersPage = (() => {
  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const [orders, parties, designs] = await Promise.all([
        API.get('/orders'),
        API.get('/parties'),
        API.get('/designs'),
      ]);

      const rows = orders.map(o => `
        <tr>
          <td>#${o.id}</td>
          <td>${o.party_name}</td>
          <td>${o.design_name}</td>
          <td>${o.quantity_pieces} pcs${o.than_received ? ` (${o.than_received} than)` : ''}</td>
          <td>₹${Number(o.rate_per_1000).toFixed(2)}/1k</td>
          <td><span class="badge badge-${o.status}">${o.status.replace('_', ' ')}</span></td>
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

      document.getElementById('add-order-btn')?.addEventListener('click', () => {
        showNewOrderModal(parties, designs, () => render(container));
      });
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }

  function showNewOrderModal(parties, designs, onSaved) {
    const activeParties = parties.filter(p => p.is_active);
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-title">New Order <button class="modal-close">✕</button></div>
        <form id="order-form">
          <div class="form-group">
            <label>Party</label>
            <select name="party_id" class="input-large" required>
              <option value="">Select party...</option>
              ${activeParties.map(p => `<option value="${p.id}" ${activeParties.length === 1 ? 'selected' : ''}>${p.name}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Design</label>
            <select name="design_id" id="order-design-select" class="input-large" required>
              <option value="">Select design...</option>
              ${designs.map(d => `<option value="${d.id}" data-rate="${d.default_rate}">${d.name} (${Number(d.stitch_count).toLocaleString()} st)</option>`).join('')}
            </select>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Quantity (pieces)</label>
              <input class="input-large" name="quantity_pieces" type="number" required min="1" value="96">
            </div>
            <div class="form-group">
              <label>Than Received</label>
              <input class="input-large" name="than_received" type="number" min="0" value="0">
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Rate per 1000 stitches (₹)</label>
              <input class="input-large" name="rate_per_1000" id="order-rate-input" type="number" step="0.01" required min="0.01" value="0.60">
            </div>
            <div class="form-group">
              <label>Thread Charge (₹)</label>
              <input class="input-large" name="thread_charge" type="number" step="0.01" min="0" value="0">
            </div>
          </div>
          <div class="form-group">
            <label>Due Date (optional)</label>
            <input class="input-large" name="due_date" type="date">
          </div>
          <div id="order-err" class="error-msg" style="display:none"></div>
          <button class="btn btn-primary btn-large btn-full" type="submit">Create Order</button>
        </form>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });

    // Auto-fill default rate from selected design
    modal.querySelector('#order-design-select')?.addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      if (opt && opt.dataset.rate) {
        modal.querySelector('#order-rate-input').value = opt.dataset.rate;
      }
    });

    modal.querySelector('#order-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await API.post('/orders', {
          party_id: parseInt(fd.get('party_id'), 10),
          design_id: parseInt(fd.get('design_id'), 10),
          quantity_pieces: parseInt(fd.get('quantity_pieces'), 10),
          than_received: parseInt(fd.get('than_received'), 10) || 0,
          rate_per_1000: parseFloat(fd.get('rate_per_1000')),
          thread_charge: parseFloat(fd.get('thread_charge')) || 0,
          due_date: fd.get('due_date') || null,
        });
        modal.remove();
        Toast.show('Order created!');
        onSaved();
      } catch (err) {
        const errEl = modal.querySelector('#order-err');
        errEl.textContent = err.message;
        errEl.style.display = 'block';
      }
    });
  }

  return { render };
})();
