// pages/production.js
'use strict';

const ProductionPage = (() => {
  async function render(container, user) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const [entries, machines, orders] = await Promise.all([
        API.get('/production'),
        API.get('/machines'),
        API.get('/orders'),
      ]);

      const today = new Date().toISOString().slice(0, 10);
      const activeMachines = machines.filter(m => m.is_active);
      const activeOrders = orders.filter(o => ['received', 'in_production'].includes(o.status));

      const machineBtns = activeMachines.map((m, idx) => `
        <button type="button" class="btn btn-large ${idx === 0 ? 'btn-primary' : 'btn-outline'} machine-pick-btn" data-id="${m.id}">
          ${m.name} <small>(${m.heads}H)</small>
        </button>
      `).join('');

      const orderOptions = activeOrders
        .map(o => `<option value="${o.id}">#${o.id} - ${o.design_name} (${o.party_name})</option>`)
        .join('');

      const rows = entries.slice(0, 50).map(e => `
        <tr>
          <td>${e.date}</td>
          <td>${e.machine_name}</td>
          <td>${e.design_name || ('#' + e.order_id)}</td>
          <td>${e.operator_name}</td>
          <td>${e.shift}</td>
          <td>${e.start_counter.toLocaleString()}</td>
          <td>${e.end_counter.toLocaleString()}</td>
          <td><strong>${(e.stitches || 0).toLocaleString()}</strong></td>
          <td>${e.sequin_used ? '✨' : '—'}</td>
          <td>${e.stopped ? '⚠️ ' + (e.stop_reason || 'stopped') : '✅'}</td>
        </tr>
      `).join('');

      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">⚙️ Production</h1>
          <button type="button" class="btn btn-danger btn-large" id="report-issue-btn">🚨 Report Issue</button>
        </div>

        <div class="card">
          <div class="card-title">➕ New Production Entry</div>
          <form id="prod-form">
            <div class="form-group">
              <label>Machine</label>
              <input type="hidden" name="machine_id" id="prod-machine-id" value="${activeMachines[0]?.id || ''}" required>
              <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">
                ${machineBtns || '<p>No active machines</p>'}
              </div>
            </div>

            <div class="form-grid-2">
              <div class="form-group">
                <label>Shift</label>
                <input type="hidden" name="shift" id="prod-shift" value="day" required>
                <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">
                  <button type="button" class="btn btn-large btn-primary shift-pick-btn" data-shift="day">☀️ Day</button>
                  <button type="button" class="btn btn-large btn-outline shift-pick-btn" data-shift="night">🌙 Night</button>
                </div>
              </div>
              <div class="form-group">
                <label>Date</label>
                <input type="date" name="date" value="${today}" required class="input-large">
              </div>
            </div>

            <div class="form-group">
              <label>Order / Design</label>
              <select name="order_id" required class="input-large">
                <option value="">Select active order...</option>
                ${orderOptions}
              </select>
            </div>

            <div class="form-grid-2">
              <div class="form-group">
                <label>Start Stitch Counter</label>
                <input type="number" name="start_counter" id="start-counter" required min="0" inputmode="numeric" class="input-large" placeholder="0">
              </div>
              <div class="form-group">
                <label>End Stitch Counter</label>
                <input type="number" name="end_counter" id="end-counter" required min="0" inputmode="numeric" class="input-large" placeholder="0">
              </div>
            </div>

            <div class="card" style="background:#f0f4ff;margin-bottom:16px;padding:12px 16px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="font-weight:600;">Calculated Stitches:</span>
                <strong id="live-stitches" style="font-size:22px;color:var(--primary);">0</strong>
              </div>
            </div>

            <div class="form-grid-2">
              <div class="form-group">
                <label style="display:flex;align-items:center;gap:8px;min-height:48px;">
                  <input type="checkbox" name="sequin_used" style="width:22px;height:22px;"> Sequin used
                </label>
              </div>
              <div class="form-group">
                <label style="display:flex;align-items:center;gap:8px;min-height:48px;">
                  <input type="checkbox" name="stopped" id="prod-stopped-cb" style="width:22px;height:22px;"> Machine stopped
                </label>
              </div>
            </div>

            <div class="form-group" id="stop-reason-group" style="display:none">
              <label>Stop Reason</label>
              <input type="text" name="stop_reason" class="input-large" placeholder="Reason for stoppage">
            </div>

            <div class="form-group">
              <label>Quality Issue / Note (optional)</label>
              <textarea name="quality_note" placeholder="Any quality observations..."></textarea>
            </div>

            <div id="prod-err" class="error-msg" style="display:none"></div>
            <div id="prod-success" class="success-msg" style="display:none"></div>
            <button type="submit" class="btn btn-primary btn-large btn-full">Save Entry</button>
          </form>
        </div>

        <div class="card">
          <div class="card-title">Recent Entries</div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Machine</th><th>Design</th><th>Operator</th><th>Shift</th><th>Start</th><th>End</th><th>Stitches</th><th>Sequin</th><th>Status</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="10" style="text-align:center">No entries yet</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;

      // Machine button picker
      container.querySelectorAll('.machine-pick-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          container.querySelectorAll('.machine-pick-btn').forEach(b => {
            b.classList.remove('btn-primary');
            b.classList.add('btn-outline');
          });
          btn.classList.remove('btn-outline');
          btn.classList.add('btn-primary');
          document.getElementById('prod-machine-id').value = btn.dataset.id;
        });
      });

      // Shift button picker
      container.querySelectorAll('.shift-pick-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          container.querySelectorAll('.shift-pick-btn').forEach(b => {
            b.classList.remove('btn-primary');
            b.classList.add('btn-outline');
          });
          btn.classList.remove('btn-outline');
          btn.classList.add('btn-primary');
          document.getElementById('prod-shift').value = btn.dataset.shift;
        });
      });

      // Live stitch calculator
      const startInput = document.getElementById('start-counter');
      const endInput = document.getElementById('end-counter');
      const liveEl = document.getElementById('live-stitches');
      function updateLiveStitches() {
        const s = parseInt(startInput.value, 10);
        const e = parseInt(endInput.value, 10);
        if (!Number.isNaN(s) && !Number.isNaN(e)) {
          const diff = e - s;
          liveEl.textContent = diff >= 0 ? diff.toLocaleString() : 'Invalid (End < Start)';
          liveEl.style.color = diff >= 0 ? 'var(--primary)' : 'var(--danger)';
        } else {
          liveEl.textContent = '0';
          liveEl.style.color = 'var(--primary)';
        }
      }
      startInput?.addEventListener('input', updateLiveStitches);
      endInput?.addEventListener('input', updateLiveStitches);

      // Stopped toggle
      const stoppedCb = document.getElementById('prod-stopped-cb');
      const stopGroup = document.getElementById('stop-reason-group');
      stoppedCb?.addEventListener('change', () => {
        stopGroup.style.display = stoppedCb.checked ? '' : 'none';
      });

      // Report Issue button
      document.getElementById('report-issue-btn')?.addEventListener('click', () => {
        showIssueModal(activeMachines, document.getElementById('prod-machine-id').value, document.getElementById('prod-shift').value);
      });

      // Form submit
      container.querySelector('#prod-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const errEl = container.querySelector('#prod-err');
        const okEl = container.querySelector('#prod-success');
        errEl.style.display = 'none';
        okEl.style.display = 'none';
        const btn = e.target.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.textContent = 'Saving...';

        try {
          const result = await API.post('/production', {
            order_id:      parseInt(fd.get('order_id'), 10),
            machine_id:    parseInt(fd.get('machine_id'), 10),
            shift:         fd.get('shift'),
            date:          fd.get('date'),
            start_counter: parseInt(fd.get('start_counter'), 10),
            end_counter:   parseInt(fd.get('end_counter'), 10),
            sequin_used:   fd.get('sequin_used') ? 1 : 0,
            stopped:       fd.get('stopped') ? 1 : 0,
            stop_reason:   fd.get('stop_reason') || null,
            quality_note:  fd.get('quality_note') || null,
          });
          Toast.show(`Entry saved! ${(result.stitches || 0).toLocaleString()} stitches`);
          render(container, user);
        } catch (err) {
          errEl.textContent = err.message;
          errEl.style.display = 'block';
          btn.disabled = false;
          btn.textContent = 'Save Entry';
        }
      });
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }

  function showIssueModal(machines, defaultMachineId, defaultShift) {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal-title">🚨 Report Issue <button class="modal-close">✕</button></div>
        <form id="issue-form">
          <div class="form-group">
            <label>Machine</label>
            <select name="machine_id" class="input-large" required>
              ${machines.map(m => `<option value="${m.id}" ${String(m.id) === String(defaultMachineId) ? 'selected' : ''}>${m.name}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Shift</label>
            <select name="shift" class="input-large" required>
              <option value="day" ${defaultShift === 'day' ? 'selected' : ''}>Day</option>
              <option value="night" ${defaultShift === 'night' ? 'selected' : ''}>Night</option>
            </select>
          </div>
          <div class="form-group">
            <label>Issue Type</label>
            <select name="issue_type" class="input-large" required>
              <option value="Machine breakdown">Machine breakdown</option>
              <option value="Power cut">Power cut</option>
              <option value="Quality issue">Quality issue</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div class="form-group">
            <label>Note</label>
            <textarea name="note" required placeholder="Describe the issue clearly..."></textarea>
          </div>
          <div class="form-group">
            <label>Photo (optional)</label>
            <input type="file" name="photo" accept="image/*">
          </div>
          <div id="issue-err" class="error-msg" style="display:none"></div>
          <button type="submit" class="btn btn-danger btn-large btn-full">Send Issue Alert</button>
        </form>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
    modal.querySelector('#issue-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const photoInput = e.target.querySelector('[name="photo"]');
      if (!photoInput.files || !photoInput.files.length) fd.delete('photo');
      try {
        await API.upload('/issues', fd);
        modal.remove();
        Toast.show('Issue reported! Owner & Supervisor notified.');
      } catch (err) {
        const errEl = modal.querySelector('#issue-err');
        errEl.textContent = err.message;
        errEl.style.display = 'block';
      }
    });
  }

  return { render };
})();
