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
          <td>${s.role.replace('_', ' ')}</td>
          <td>${s.shift === 'night' ? '🌙 Night' : '☀️ Day'}</td>
          <td>₹${Number(s.salary || 0).toLocaleString()}</td>
          <td>
            ${s.telegram_chat_id
              ? `<span class="badge badge-approved">Linked</span>`
              : (s.link_code ? `<span class="badge badge-pending">Code: ${s.link_code}</span>` : `<span class="badge badge-absent">Not Linked</span>`)}
          </td>
          <td><span class="badge ${s.is_active ? 'badge-approved' : 'badge-absent'}">${s.is_active ? 'Active' : 'Inactive'}</span></td>
          <td>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-sm btn-outline edit-staff-btn" data-id="${s.id}">Edit</button>
              ${s.telegram_chat_id
                ? `<button class="btn btn-sm btn-danger unlink-staff-btn" data-id="${s.id}">Unlink</button>`
                : `<button class="btn btn-sm btn-primary link-code-btn" data-id="${s.id}">Link Code</button>`}
            </div>
          </td>
        </tr>
      `).join('');

      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">👥 Staff</h1>
          <button class="btn btn-primary" id="add-staff-btn">➕ Add Staff</button>
        </div>
        <div class="card">
          <div class="table-wrap"><table>
            <thead><tr><th>#</th><th>Name</th><th>Role</th><th>Default Shift</th><th>Salary</th><th>Telegram</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="8" style="text-align:center">No staff found</td></tr>'}</tbody>
          </table></div>
        </div>
      `;

      document.getElementById('add-staff-btn')?.addEventListener('click', () => showStaffModal(null, () => render(container)));

      container.querySelectorAll('.edit-staff-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const member = staff.find(s => s.id === Number(btn.dataset.id));
          if (member) showStaffModal(member, () => render(container));
        });
      });

      container.querySelectorAll('.link-code-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          try {
            const res = await API.get(`/staff/${btn.dataset.id}/link-code`);
            showLinkCodeModal(res, () => render(container));
          } catch (err) {
            Toast.show(err.message);
          }
        });
      });

      container.querySelectorAll('.unlink-staff-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          try {
            await API.post(`/staff/${btn.dataset.id}/unlink`, {});
            Toast.show('Telegram unlinked');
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

  function showLinkCodeModal(info, onClose) {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-title">Telegram Link Code <button class="modal-close">✕</button></div>
        <p>Ask <strong>${info.name}</strong> to open the factory Telegram bot, tap <strong>/start</strong>, and send:</p>
        <div class="card" style="background:#f0f4ff;text-align:center;font-size:24px;font-weight:700;letter-spacing:2px;margin:12px 0;">
          ${info.link_code}
        </div>
        <p style="font-size:13px;color:var(--text-secondary);">Or send: <code>/link ${info.link_code}</code></p>
        <button class="btn btn-primary btn-large btn-full" id="link-done-btn">Done</button>
      </div>
    `;
    document.body.appendChild(modal);
    const close = () => { modal.remove(); onClose(); };
    modal.querySelector('.modal-close').addEventListener('click', close);
    modal.querySelector('#link-done-btn').addEventListener('click', close);
    modal.addEventListener('click', e => { if (e.target === modal) close(); });
  }

  function showStaffModal(member, onSaved) {
    const isEdit = Boolean(member);
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-title">${isEdit ? 'Edit Staff' : 'Add Staff'} <button class="modal-close">✕</button></div>
        <form id="staff-form">
          <div class="form-group">
            <label>Name</label>
            <input name="name" class="input-large" required placeholder="Full name" value="${member?.name || ''}">
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Role</label>
              <select name="role" class="input-large" required>
                <option value="operator" ${member?.role === 'operator' ? 'selected' : ''}>Operator</option>
                <option value="supervisor" ${member?.role === 'supervisor' ? 'selected' : ''}>Supervisor</option>
                <option value="thread_cutting" ${member?.role === 'thread_cutting' ? 'selected' : ''}>Thread Cutting</option>
                <option value="admin" ${member?.role === 'admin' ? 'selected' : ''}>Admin</option>
                <option value="owner" ${member?.role === 'owner' ? 'selected' : ''}>Owner</option>
              </select>
            </div>
            <div class="form-group">
              <label>Default Shift</label>
              <select name="shift" class="input-large" required>
                <option value="day" ${member?.shift !== 'night' ? 'selected' : ''}>☀️ Day</option>
                <option value="night" ${member?.shift === 'night' ? 'selected' : ''}>🌙 Night</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Fixed Monthly Salary (₹)</label>
            <input name="salary" type="number" min="0" class="input-large" value="${member?.salary || 0}">
          </div>
          ${isEdit ? `
          <div class="form-group">
            <label><input type="checkbox" name="is_active" ${member?.is_active ? 'checked' : ''}> Active</label>
          </div>` : ''}
          <div id="staff-err" class="error-msg" style="display:none"></div>
          <button type="submit" class="btn btn-primary btn-large btn-full">${isEdit ? 'Update Staff' : 'Save Staff'}</button>
        </form>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    modal.querySelector('#staff-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        name: fd.get('name').trim(),
        role: fd.get('role'),
        shift: fd.get('shift'),
        salary: parseFloat(fd.get('salary')) || 0,
      };
      if (isEdit) payload.is_active = fd.get('is_active') ? 1 : 0;

      try {
        if (isEdit) {
          await API.put(`/staff/${member.id}`, payload);
          Toast.show('Staff updated!');
        } else {
          await API.post('/staff', payload);
          Toast.show('Staff added!');
        }
        modal.remove();
        onSaved();
      } catch (err) {
        const errEl = modal.querySelector('#staff-err');
        errEl.textContent = err.message;
        errEl.style.display = 'block';
      }
    });
  }

  return { render };
})();
