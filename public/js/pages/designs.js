// pages/designs.js
'use strict';

const DesignsPage = (() => {
  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const designs = await API.get('/designs');
      const rows = designs.map(d => `
        <tr>
          <td>
            ${d.image_path
              ? `<img src="${d.image_path}" alt="${d.name}" style="width:44px;height:44px;object-fit:cover;border-radius:6px;">`
              : '<span style="font-size:24px;">🎨</span>'}
          </td>
          <td><strong>${d.name}</strong>${d.notes ? `<br><small style="color:var(--text-secondary)">${d.notes}</small>` : ''}</td>
          <td>${Number(d.stitch_count).toLocaleString()}</td>
          <td>₹${Number(d.default_rate).toFixed(2)}/1k</td>
          <td>${d.has_sequin ? '✅' : '—'}</td>
          <td>
            <span class="badge badge-${d.approval_status}">${d.approval_status}</span>
            ${d.approval_date ? `<br><small style="color:var(--text-secondary)">${d.approval_date}</small>` : ''}
          </td>
          <td>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-sm btn-outline toggle-approval-btn" data-id="${d.id}" data-status="${d.approval_status}">
                ${d.approval_status === 'approved' ? 'Mark Pending' : 'Approve'}
              </button>
              <button class="btn btn-sm btn-outline edit-design-btn" data-id="${d.id}">Edit</button>
            </div>
          </td>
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
              <thead><tr><th>Sketch</th><th>Name</th><th>Stitches</th><th>Rate</th><th>Sequin</th><th>WhatsApp Approval</th><th>Actions</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="7" style="text-align:center">No designs found</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById('add-design-btn')?.addEventListener('click', () => showModal(null));
      container.querySelectorAll('.edit-design-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const design = designs.find(d => d.id === Number(btn.dataset.id));
          if (design) showModal(design);
        });
      });
      container.querySelectorAll('.toggle-approval-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const nextStatus = btn.dataset.status === 'approved' ? 'pending' : 'approved';
          try {
            await API.put(`/designs/${btn.dataset.id}/approval`, { approval_status: nextStatus });
            Toast.show(`Design marked ${nextStatus}`);
            render(container);
          } catch (err) {
            Toast.show(err.message);
          }
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }

  function showModal(design) {
    const isEdit = Boolean(design);
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-title">${isEdit ? 'Edit Design' : 'Add Design'} <button class="modal-close">✕</button></div>
        <form id="design-form">
          <div class="form-group">
            <label>Design Name / Number</label>
            <input class="input-large" name="name" required placeholder="e.g. Flower Border" value="${design?.name || ''}">
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Stitch Count</label>
              <input class="input-large" name="stitch_count" type="number" required min="1" value="${design?.stitch_count || ''}">
            </div>
            <div class="form-group">
              <label>Default Rate (₹ per 1000)</label>
              <input class="input-large" name="default_rate" type="number" step="0.01" required min="0.01" value="${design?.default_rate || '0.60'}">
            </div>
          </div>
          <div class="form-group">
            <label><input type="checkbox" name="has_sequin" ${design?.has_sequin ? 'checked' : ''}> Sequin required</label>
          </div>
          <div class="form-group">
            <label>Party WhatsApp Approval</label>
            <select name="approval_status" class="input-large">
              <option value="pending" ${design?.approval_status !== 'approved' ? 'selected' : ''}>Pending</option>
              <option value="approved" ${design?.approval_status === 'approved' ? 'selected' : ''}>Approved</option>
            </select>
          </div>
          <div class="form-group">
            <label>Sketch / Sample Image</label>
            <input type="file" name="image" accept="image/*">
          </div>
          <div class="form-group">
            <label>Notes</label>
            <textarea name="notes" placeholder="Optional notes...">${design?.notes || ''}</textarea>
          </div>
          <div id="design-err" class="error-msg" style="display:none"></div>
          <button class="btn btn-primary btn-large btn-full" type="submit">${isEdit ? 'Update Design' : 'Save Design'}</button>
        </form>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
    modal.querySelector('#design-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const formEl = e.target;
      const fd = new FormData(formEl);
      fd.set('has_sequin', formEl.querySelector('[name="has_sequin"]').checked ? '1' : '0');
      const fileInput = formEl.querySelector('[name="image"]');
      if (!fileInput.files || !fileInput.files.length) {
        fd.delete('image');
      }

      try {
        if (isEdit) {
          const token = API.getToken();
          const res = await fetch(`/api/designs/${design.id}`, {
            method: 'PUT',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body: fd,
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Failed to update design');
          Toast.show('Design updated!');
        } else {
          await API.upload('/designs', fd);
          Toast.show('Design added!');
        }
        modal.remove();
        render(document.getElementById('main-content'));
      } catch (err) {
        const errEl = modal.querySelector('#design-err');
        errEl.textContent = err.message;
        errEl.style.display = 'block';
      }
    });
  }

  return { render };
})();
