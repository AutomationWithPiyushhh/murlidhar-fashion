// pages/orders.js
'use strict';

const OrdersPage = (() => {
  let currentStatusFilter = '';

  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const query = currentStatusFilter ? `/orders?status=${encodeURIComponent(currentStatusFilter)}` : '/orders';
      const [orders, parties, designs] = await Promise.all([
        API.get(query),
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
          <td><strong>${Number(o.total_stitches || 0).toLocaleString()}</strong></td>
          <td><span class="badge badge-${o.status}">${o.status.replace('_', ' ')}</span></td>
          <td>${o.due_date || '—'}</td>
          <td><button class="btn btn-sm btn-outline view-order-btn" data-id="${o.id}">Details</button></td>
        </tr>
      `).join('');

      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">📦 Orders</h1>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <select id="order-status-filter" style="min-height:40px;">
              <option value="" ${currentStatusFilter === '' ? 'selected' : ''}>All Statuses</option>
              <option value="received" ${currentStatusFilter === 'received' ? 'selected' : ''}>Received</option>
              <option value="in_production" ${currentStatusFilter === 'in_production' ? 'selected' : ''}>In Production</option>
              <option value="completed" ${currentStatusFilter === 'completed' ? 'selected' : ''}>Completed</option>
              <option value="billed" ${currentStatusFilter === 'billed' ? 'selected' : ''}>Billed</option>
              <option value="paid" ${currentStatusFilter === 'paid' ? 'selected' : ''}>Paid</option>
            </select>
            <button class="btn btn-primary" id="add-order-btn">➕ New Order</button>
          </div>
        </div>
        <div class="card">
          <div class="table-wrap">
            <table>
              <thead><tr><th>#</th><th>Party</th><th>Design</th><th>Qty</th><th>Rate</th><th>Stitches Done</th><th>Status</th><th>Due</th><th>Action</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="9" style="text-align:center">No orders found</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById('order-status-filter')?.addEventListener('change', (e) => {
        currentStatusFilter = e.target.value;
        render(container);
      });

      document.getElementById('add-order-btn')?.addEventListener('click', () => {
        showNewOrderModal(parties, designs, () => render(container));
      });

      container.querySelectorAll('.view-order-btn').forEach(btn => {
        btn.addEventListener('click', () => showOrderDetailModal(btn.dataset.id, () => render(container)));
      });
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }

  async function showOrderDetailModal(orderId, onUpdated) {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `<div class="modal"><div class="loading-state"><div class="spinner"></div> Loading order...</div></div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });

    try {
      const [order, summary] = await Promise.all([
        API.get(`/orders/${orderId}`),
        API.get(`/orders/${orderId}/production-summary`),
      ]);

      const machineRows = (summary.by_machine || []).map(m => `
        <tr><td>${m.machine_name}</td><td>${m.entries}</td><td>${Number(m.stitches).toLocaleString()}</td></tr>
      `).join('');

      const statuses = ['received', 'in_production', 'completed', 'billed', 'paid'];
      const statusBtns = statuses.map(s => `
        <button type="button" class="btn btn-sm ${order.status === s ? 'btn-primary' : 'btn-outline'} status-change-btn" data-status="${s}">
          ${s.replace('_', ' ')}
        </button>
      `).join('');

      modal.querySelector('.modal').innerHTML = `
        <div class="modal-title">Order #${order.id} — ${order.design_name} <button class="modal-close">✕</button></div>
        <div style="margin-bottom:12px;">
          <div><strong>Party:</strong> ${order.party_name}</div>
          <div><strong>Qty:</strong> ${order.quantity_pieces} pcs (${order.than_received} than)</div>
          <div><strong>Rate:</strong> ₹${Number(order.rate_per_1000).toFixed(2)} / 1000 stitches</div>
          <div><strong>Thread Charge:</strong> ₹${Number(order.thread_charge || 0).toFixed(2)}</div>
          <div><strong>Total Stitches Done:</strong> <strong>${Number(summary.total_stitches || 0).toLocaleString()}</strong></div>
        </div>
        <div style="margin-bottom:14px;">
          <label style="display:block;font-weight:600;margin-bottom:6px;">Change Status:</label>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">${statusBtns}</div>
        </div>
        <div class="card-title" style="font-size:15px;">Production by Machine</div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Machine</th><th>Entries</th><th>Stitches</th></tr></thead>
            <tbody>${machineRows || '<tr><td colspan="3" style="text-align:center">No production entries yet</td></tr>'}</tbody>
          </table>
        </div>
      `;

      modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
      modal.querySelectorAll('.status-change-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          try {
            await API.put(`/orders/${order.id}/status`, { status: btn.dataset.status });
            Toast.show(`Order #${order.id} marked ${btn.dataset.status.replace('_', ' ')}`);
            modal.remove();
            onUpdated();
          } catch (err) {
            Toast.show(err.message);
          }
        });
      });
    } catch (err) {
      modal.querySelector('.modal').innerHTML = `<p class="error-msg">${err.message}</p>`;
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
