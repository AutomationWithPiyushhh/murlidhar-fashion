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
              <thead><tr><th>#</th><th>Name</th><th>Heads</th><th>Sequin</th><th>Status</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="5" style="text-align:center">No machines found</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;
      document.getElementById('add-machine-btn')?.addEventListener('click', () => showAddModal());
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }

  function showAddModal() {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-title">Add Machine <button class="modal-close">✕</button></div>
        <form id="machine-form">
          <div class="form-group"><label>Name</label><input class="input-large" name="name" required placeholder="e.g. M5"></div>
          <div class="form-group"><label>Heads</label><input class="input-large" name="heads" type="number" required placeholder="e.g. 18"></div>
          <div class="form-group"><label><input type="checkbox" name="has_sequin"> Has Sequin</label></div>
          <div id="machine-err" class="error-msg" style="display:none"></div>
          <button class="btn btn-primary btn-large btn-full" type="submit">Save Machine</button>
        </form>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
    modal.querySelector('#machine-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await API.post('/machines', {
          name: fd.get('name'),
          heads: parseInt(fd.get('heads'), 10),
          has_sequin: fd.get('has_sequin') ? 1 : 0,
        });
        modal.remove();
        Toast.show('Machine added!');
        render(document.getElementById('main-content'));
      } catch (err) {
        const errEl = modal.querySelector('#machine-err');
        errEl.textContent = err.message; errEl.style.display = 'block';
      }
    });
  }

  return { render };
})();
