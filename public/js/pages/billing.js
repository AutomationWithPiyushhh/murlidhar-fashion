// pages/billing.js
'use strict';

const BillingPage = (() => {
  async function openPdf(url) {
    try {
      const token = API.getToken();
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Failed to generate PDF');
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank');
    } catch (err) {
      Toast.show(err.message);
    }
  }

  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const [challans, invoices, orders] = await Promise.all([
        API.get('/billing/challans'),
        API.get('/billing/invoices'),
        API.get('/orders'),
      ]);

      const challanRows = challans.map(c => `
        <tr>
          <td><strong>${c.challan_number}</strong></td>
          <td>${c.party_name}</td>
          <td>${c.design_name || ('#' + c.order_id)}</td>
          <td>${c.challan_date}</td>
          <td>${c.than_count}</td>
          <td>${c.pieces_count}</td>
          <td><button class="btn btn-sm btn-outline challan-pdf-btn" data-id="${c.id}">📄 PDF</button></td>
        </tr>
      `).join('');

      const invoiceRows = invoices.map(i => `
        <tr style="${i.is_overdue ? 'background:#ffebee;' : ''}">
          <td><strong>${i.invoice_number}</strong></td>
          <td>${i.party_name}</td>
          <td>${i.invoice_date}</td>
          <td>₹${Number(i.total_amount).toFixed(2)}</td>
          <td>₹${Number(i.balance).toFixed(2)}</td>
          <td>${i.due_date} ${i.is_overdue ? '<span class="badge badge-absent">OVERDUE</span>' : ''}</td>
          <td><button class="btn btn-sm btn-primary invoice-pdf-btn" data-id="${i.id}">📄 PDF</button></td>
        </tr>
      `).join('');

      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">🧾 Billing & Challans</h1>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-outline" id="new-challan-btn">➕ New Challan</button>
            <button class="btn btn-primary" id="new-invoice-btn">➕ New Invoice</button>
          </div>
        </div>

        <div class="card">
          <div class="card-title">Tax Invoices (5% GST)</div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Invoice#</th><th>Party</th><th>Date</th><th>Total</th><th>Balance</th><th>Due</th><th>PDF</th></tr></thead>
              <tbody>${invoiceRows || '<tr><td colspan="7" style="text-align:center">No invoices yet</td></tr>'}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-title">Job-Work Challans</div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Challan#</th><th>Party</th><th>Design</th><th>Date</th><th>Than</th><th>Pieces</th><th>PDF</th></tr></thead>
              <tbody>${challanRows || '<tr><td colspan="7" style="text-align:center">No challans yet</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById('new-challan-btn')?.addEventListener('click', () => {
        showChallanModal(orders, () => render(container));
      });
      document.getElementById('new-invoice-btn')?.addEventListener('click', () => {
        showInvoiceModal(orders, challans, () => render(container));
      });

      container.querySelectorAll('.challan-pdf-btn').forEach(btn => {
        btn.addEventListener('click', () => openPdf(`/api/billing/challans/${btn.dataset.id}/pdf`));
      });
      container.querySelectorAll('.invoice-pdf-btn').forEach(btn => {
        btn.addEventListener('click', () => openPdf(`/api/billing/invoices/${btn.dataset.id}/pdf`));
      });
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }

  function showChallanModal(orders, onSaved) {
    const today = new Date().toISOString().slice(0, 10);
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-title">New Job-Work Challan <button class="modal-close">✕</button></div>
        <form id="challan-form">
          <div class="form-group">
            <label>Order</label>
            <select name="order_id" id="ch-order-select" class="input-large" required>
              <option value="">Select order...</option>
              ${orders.map(o => `<option value="${o.id}" data-than="${o.than_received}" data-pcs="${o.quantity_pieces}">#${o.id} - ${o.design_name} (${o.party_name})</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Challan Date</label>
            <input class="input-large" type="date" name="challan_date" value="${today}" required>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Than Count</label>
              <input class="input-large" type="number" name="than_count" id="ch-than" min="0" value="0">
            </div>
            <div class="form-group">
              <label>Pieces Count</label>
              <input class="input-large" type="number" name="pieces_count" id="ch-pcs" min="0" value="96">
            </div>
          </div>
          <div id="ch-err" class="error-msg" style="display:none"></div>
          <button type="submit" class="btn btn-primary btn-large btn-full">Create Challan</button>
        </form>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
    modal.querySelector('#ch-order-select')?.addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      if (opt) {
        modal.querySelector('#ch-than').value = opt.dataset.than || 0;
        modal.querySelector('#ch-pcs').value = opt.dataset.pcs || 0;
      }
    });
    modal.querySelector('#challan-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await API.post('/billing/challans', {
          order_id: parseInt(fd.get('order_id'), 10),
          challan_date: fd.get('challan_date'),
          than_count: parseInt(fd.get('than_count'), 10) || 0,
          pieces_count: parseInt(fd.get('pieces_count'), 10) || 0,
        });
        modal.remove();
        Toast.show(`Challan ${res.challan_number} created!`);
        onSaved();
      } catch (err) {
        const errEl = modal.querySelector('#ch-err');
        errEl.textContent = err.message;
        errEl.style.display = 'block';
      }
    });
  }

  function showInvoiceModal(orders, challans, onSaved) {
    const today = new Date().toISOString().slice(0, 10);
    const defaultDue = new Date(Date.now() + 65 * 86400000).toISOString().slice(0, 10);
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-title">New GST Tax Invoice <button class="modal-close">✕</button></div>
        <form id="invoice-form">
          <div class="form-group">
            <label>Order</label>
            <select name="order_id" id="inv-order-select" class="input-large" required>
              <option value="">Select order...</option>
              ${orders.map(o => `
                <option value="${o.id}" data-stitches="${o.total_stitches || 0}" data-rate="${o.rate_per_1000}" data-thread="${o.thread_charge || 0}">
                  #${o.id} - ${o.design_name} (${Number(o.total_stitches || 0).toLocaleString()} st)
                </option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Linked Challan (optional)</label>
            <select name="challan_id" class="input-large">
              <option value="">None</option>
              ${challans.map(c => `<option value="${c.id}">${c.challan_number} (Order #${c.order_id})</option>`).join('')}
            </select>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Invoice Date</label>
              <input class="input-large" type="date" name="invoice_date" id="inv-date" value="${today}" required>
            </div>
            <div class="form-group">
              <label>Due Date (60-70 days)</label>
              <input class="input-large" type="date" name="due_date" id="inv-due" value="${defaultDue}" required>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Total Stitches</label>
              <input class="input-large" type="number" name="total_stitches" id="inv-stitches" required min="0" value="0">
            </div>
            <div class="form-group">
              <label>Thread Charge (₹)</label>
              <input class="input-large" type="number" step="0.01" name="thread_charge" id="inv-thread" min="0" value="0">
            </div>
          </div>
          <div class="card" style="background:#f0f4ff;padding:10px 14px;margin-bottom:14px;">
            <div id="inv-preview" style="font-size:14px;">Select an order to preview GST & total.</div>
          </div>
          <div id="inv-err" class="error-msg" style="display:none"></div>
          <button type="submit" class="btn btn-primary btn-large btn-full">Generate Tax Invoice</button>
        </form>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });

    let currentRate = 0;
    function updatePreview() {
      const stitches = parseFloat(modal.querySelector('#inv-stitches').value) || 0;
      const thread = parseFloat(modal.querySelector('#inv-thread').value) || 0;
      const stitchAmt = (stitches / 1000) * currentRate;
      const sub = stitchAmt + thread;
      const gst = sub * 0.05;
      const total = sub + gst;
      modal.querySelector('#inv-preview').innerHTML = `
        Stitches: ₹${stitchAmt.toFixed(2)} + Thread: ₹${thread.toFixed(2)} = Subtotal: ₹${sub.toFixed(2)}<br>
        5% GST (CGST 2.5% + SGST 2.5%): ₹${gst.toFixed(2)}<br>
        <strong>Grand Total: ₹${total.toFixed(2)}</strong>
      `;
    }

    modal.querySelector('#inv-order-select')?.addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      if (opt && opt.value) {
        currentRate = parseFloat(opt.dataset.rate) || 0;
        modal.querySelector('#inv-stitches').value = opt.dataset.stitches || 0;
        modal.querySelector('#inv-thread').value = opt.dataset.thread || 0;
        updatePreview();
      }
    });
    modal.querySelector('#inv-stitches')?.addEventListener('input', updatePreview);
    modal.querySelector('#inv-thread')?.addEventListener('input', updatePreview);

    modal.querySelector('#invoice-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await API.post('/billing/invoices', {
          order_id: parseInt(fd.get('order_id'), 10),
          challan_id: fd.get('challan_id') ? parseInt(fd.get('challan_id'), 10) : null,
          invoice_date: fd.get('invoice_date'),
          due_date: fd.get('due_date'),
          total_stitches: parseInt(fd.get('total_stitches'), 10) || 0,
          thread_charge: parseFloat(fd.get('thread_charge')) || 0,
        });
        modal.remove();
        Toast.show(`Invoice ${res.invoice_number} created! Total ₹${res.total_amount}`);
        onSaved();
      } catch (err) {
        const errEl = modal.querySelector('#inv-err');
        errEl.textContent = err.message;
        errEl.style.display = 'block';
      }
    });
  }

  return { render };
})();
