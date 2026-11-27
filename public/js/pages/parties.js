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
          <td><strong>${p.name}</strong>${p.address ? `<br><small style="color:var(--text-secondary)">${p.address}</small>` : ''}</td>
          <td>${p.gstin || '—'}</td>
          <td>${p.payment_terms_days} days</td>
          <td><span class="badge ${p.is_active ? 'badge-approved' : 'badge-absent'}">${p.is_active ? 'Active' : 'Inactive'}</span></td>
          <td><button class="btn btn-sm btn-outline edit-party-btn" data-id="${p.id}">Edit</button></td>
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
              <thead><tr><th>#</th><th>Name</th><th>GSTIN</th><th>Payment Terms</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="6" style="text-align:center">No parties found</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById('add-party-btn')?.addEventListener('click', () => showModal(null));
      container.querySelectorAll('.edit-party-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const party = parties.find(p => p.id === Number(btn.dataset.id));
          if (party) showModal(party);
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }

  function showModal(party) {
    const isEdit = Boolean(party);
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-title">${isEdit ? 'Edit Party' : 'Add Party'} <button class="modal-close">✕</button></div>
        <form id="party-form">
          <div class="form-group">
            <label>Party Name</label>
            <input class="input-large" name="name" required placeholder="e.g. Textile Exports Pvt Ltd" value="${party?.name || ''}">
          </div>
          <div class="form-group">
            <label>GSTIN</label>
            <input class="input-large" name="gstin" placeholder="e.g. 24AABCT1234F1Z5" value="${party?.gstin || ''}">
          </div>
          <div class="form-group">
            <label>Address</label>
            <textarea name="address" placeholder="Factory / office address">${party?.address || ''}</textarea>
          </div>
          <div class="form-group">
            <label>Payment Terms (days)</label>
            <input class="input-large" name="payment_terms_days" type="number" required min="1" value="${party?.payment_terms_days || 65}">
          </div>
          ${isEdit ? `
          <div class="form-group">
            <label><input type="checkbox" name="is_active" ${party?.is_active ? 'checked' : ''}> Active</label>
          </div>` : ''}
          <div id="party-err" class="error-msg" style="display:none"></div>
          <button class="btn btn-primary btn-large btn-full" type="submit">${isEdit ? 'Update Party' : 'Save Party'}</button>
        </form>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
    modal.querySelector('#party-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        name: fd.get('name').trim(),
        gstin: fd.get('gstin').trim() || null,
        address: fd.get('address').trim() || null,
        payment_terms_days: parseInt(fd.get('payment_terms_days'), 10) || 65,
      };
      if (isEdit) payload.is_active = fd.get('is_active') ? 1 : 0;

      try {
        if (isEdit) {
          await API.put(`/parties/${party.id}`, payload);
          Toast.show('Party updated!');
        } else {
          await API.post('/parties', payload);
          Toast.show('Party added!');
        }
        modal.remove();
        render(document.getElementById('main-content'));
      } catch (err) {
        const errEl = modal.querySelector('#party-err');
        errEl.textContent = err.message;
        errEl.style.display = 'block';
      }
    });
  }

  return { render };
})();
