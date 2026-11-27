// pages/staff.js
'use strict';

const StaffPage = (() => {
  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const staff = await API.get('/staff');
      const rows = staff.map(s => `
        <tr>
          <td>${s.id}</td>
          <td><strong>${s.name}</strong></td>
          <td>${s.role}</td>
          <td>${s.username}</td>
          <td><span class="badge ${s.is_active ? 'badge-approved' : 'badge-absent'}">${s.is_active ? 'Active' : 'Inactive'}</span></td>
        </tr>
      `).join('');
      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">👥 Staff</h1>
          <button class="btn btn-primary" id="add-staff-btn">➕ Add</button>
        </div>
        <div class="card">
          <div class="table-wrap"><table>
            <thead><tr><th>#</th><th>Name</th><th>Role</th><th>Username</th><th>Status</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="5" style="text-align:center">No staff found</td></tr>'}</tbody>
          </table></div>
        </div>
      `;
      document.getElementById('add-staff-btn')?.addEventListener('click', () => showAddModal(container));
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }

  function showAddModal(container) {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-title">Add Staff <button class="modal-close">✕</button></div>
        <form id="staff-form">
          <div class="form-group"><label>Name</label><input name="name" class="input-large" required placeholder="Full name"></div>
          <div class="form-group"><label>Role</label>
            <select name="role" required>
              <option value="operator">Operator</option>
              <option value="supervisor">Supervisor</option>
              <option value="admin">Admin</option>
              <option value="owner">Owner</option>
            </select>
          </div>
          <div class="form-group"><label>Username</label><input name="username" class="input-large" required placeholder="Login username"></div>
          <div class="form-group"><label>Password</label><input type="password" name="password" class="input-large" required placeholder="Min 6 chars"></div>
          <div id="staff-err" class="error-msg" style="display:none"></div>
          <button type="submit" class="btn btn-primary btn-large btn-full">Save</button>
        </form>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    modal.querySelector('#staff-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await API.post('/staff', {
          name: fd.get('name'), role: fd.get('role'),
          username: fd.get('username'), password: fd.get('password'),
        });
        modal.remove();
        Toast.show('Staff added!');
        render(container);
      } catch (err) {
        const errEl = modal.querySelector('#staff-err');
        errEl.textContent = err.message; errEl.style.display = 'block';
      }
    });
  }

  return { render };
})();
