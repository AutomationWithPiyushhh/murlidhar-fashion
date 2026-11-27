// pages/machines.js
'use strict';

const MachinesPage = (() => {
  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const machines = await API.get('/machines');
      const rows = machines.map(m => `
        <tr>
          <td>${m.id}</td>
          <td><strong>${m.name}</strong></td>
          <td>${m.heads}</td>
          <td>${m.has_sequin ? '✅' : '—'}</td>
          <td><span class="badge ${m.is_active ? 'badge-approved' : 'badge-absent'}">${m.is_active ? 'Active' : 'Inactive'}</span></td>
          <td><button class="btn btn-sm btn-outline edit-machine-btn" data-id="${m.id}">Edit</button></td>
        </tr>
      `).join('');

      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">🏭 Machines</h1>
          <button class="btn btn-primary" id="add-machine-btn">➕ Add</button>
        </div>
        <div class="card">
          <div class="table-wrap">
            <table>
              <thead><tr><th>#</th><th>Name</th><th>Heads</th><th>Sequin</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="6" style="text-align:center">No machines found</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById('add-machine-btn')?.addEventListener('click', () => showModal(null));
      container.querySelectorAll('.edit-machine-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const machine = machines.find(m => m.id === Number(btn.dataset.id));
          if (machine) showModal(machine);
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }

  function showModal(machine) {
    const isEdit = Boolean(machine);
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-title">${isEdit ? 'Edit Machine' : 'Add Machine'} <button class="modal-close">✕</button></div>
        <form id="machine-form">
          <div class="form-group">
            <label>Name</label>
            <input class="input-large" name="name" required placeholder="e.g. M5" value="${machine?.name || ''}">
          </div>
          <div class="form-group">
            <label>Heads</label>
            <input class="input-large" name="heads" type="number" required placeholder="e.g. 18" value="${machine?.heads || ''}">
          </div>
          <div class="form-group">
            <label><input type="checkbox" name="has_sequin" ${machine?.has_sequin ? 'checked' : ''}> Multi-sequin attachment available</label>
          </div>
          ${isEdit ? `
          <div class="form-group">
            <label><input type="checkbox" name="is_active" ${machine?.is_active ? 'checked' : ''}> Active</label>
          </div>` : ''}
          <div id="machine-err" class="error-msg" style="display:none"></div>
          <button class="btn btn-primary btn-large btn-full" type="submit">${isEdit ? 'Update Machine' : 'Save Machine'}</button>
        </form>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
    modal.querySelector('#machine-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        name: fd.get('name').trim(),
        heads: parseInt(fd.get('heads'), 10),
        has_sequin: fd.get('has_sequin') ? 1 : 0,
      };
      if (isEdit) payload.is_active = fd.get('is_active') ? 1 : 0;

      try {
        if (isEdit) {
          await API.put(`/machines/${machine.id}`, payload);
          Toast.show('Machine updated!');
        } else {
          await API.post('/machines', payload);
          Toast.show('Machine added!');
        }
        modal.remove();
        render(document.getElementById('main-content'));
      } catch (err) {
        const errEl = modal.querySelector('#machine-err');
        errEl.textContent = err.message;
        errEl.style.display = 'block';
      }
    });
  }

  return { render };
})();
