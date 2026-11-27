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
      const machineOptions = machines.filter(m => m.is_active)
        .map(m => `<option value="${m.id}">${m.name} (${m.heads} heads)</option>`).join('');
      const orderOptions = orders.filter(o => ['received','in_production'].includes(o.status))
        .map(o => `<option value="${o.id}">#${o.id} - ${o.design_name} (${o.party_name})</option>`).join('');

      const rows = entries.slice(0, 50).map(e => `
        <tr>
          <td>${e.date}</td>
          <td>${e.machine_name}</td>
          <td>${e.operator_name}</td>
          <td>${e.shift}</td>
          <td>${e.start_counter.toLocaleString()}</td>
          <td>${e.end_counter.toLocaleString()}</td>
          <td><strong>${(e.stitches || 0).toLocaleString()}</strong></td>
          <td>${e.stopped ? '⚠️ ' + (e.stop_reason || 'stopped') : '✅'}</td>
        </tr>
      `).join('');

      container.innerHTML = `
        <div class="page-header"><h1 class="page-heading">⚙️ Production</h1></div>

        <!-- New Entry Form -->
        <div class="card">
          <div class="card-title">➕ New Entry</div>
          <form id="prod-form">
            <div class="form-grid-2">
              <div class="form-group">
                <label>Order</label>
                <select name="order_id" required>
                  <option value="">Select order...</option>
                  ${orderOptions}
                </select>
              </div>
              <div class="form-group">
                <label>Machine</label>
                <select name="machine_id" required>
                  <option value="">Select machine...</option>
                  ${machineOptions}
                </select>
              </div>
              <div class="form-group">
                <label>Date</label>
                <input type="date" name="date" value="${today}" required>
              </div>
              <div class="form-group">
                <label>Shift</label>
                <select name="shift" required>
                  <option value="day">Day</option>
                  <option value="night">Night</option>
                </select>
              </div>
              <div class="form-group">
                <label>Start Counter</label>
                <input type="number" name="start_counter" required min="0" class="input-large">
              </div>
              <div class="form-group">
                <label>End Counter</label>
                <input type="number" name="end_counter" required min="0" class="input-large">
              </div>
            </div>
            <div class="form-group">
              <label><input type="checkbox" name="stopped"> Machine Stopped</label>
            </div>
            <div class="form-group" id="stop-reason-group" style="display:none">
              <label>Stop Reason</label>
              <input type="text" name="stop_reason" placeholder="Reason for stoppage">
            </div>
            <div class="form-group">
              <label>Quality Note (optional)</label>
              <textarea name="quality_note" placeholder="Any quality observations..."></textarea>
            </div>
            <div id="prod-err" class="error-msg" style="display:none"></div>
            <div id="prod-success" class="success-msg" style="display:none"></div>
            <button type="submit" class="btn btn-primary btn-large btn-full">Save Entry</button>
          </form>
        </div>

        <!-- Recent entries -->
        <div class="card">
          <div class="card-title">Recent Entries</div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Machine</th><th>Operator</th><th>Shift</th><th>Start</th><th>End</th><th>Stitches</th><th>Status</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="8" style="text-align:center">No entries yet</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;

      // Wire stopped checkbox
      const stoppedCb = container.querySelector('[name="stopped"]');
      const stopGroup = container.querySelector('#stop-reason-group');
      stoppedCb?.addEventListener('change', () => {
        stopGroup.style.display = stoppedCb.checked ? '' : 'none';
      });

      // Wire form submit
      container.querySelector('#prod-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const errEl = container.querySelector('#prod-err');
        const okEl  = container.querySelector('#prod-success');
        errEl.style.display = 'none';
        okEl.style.display = 'none';
        const btn = e.target.querySelector('button[type="submit"]');
        btn.disabled = true; btn.textContent = 'Saving...';

        try {
          const result = await API.post('/production', {
            order_id:      parseInt(fd.get('order_id'), 10),
            machine_id:    parseInt(fd.get('machine_id'), 10),
            shift:         fd.get('shift'),
            date:          fd.get('date'),
            start_counter: parseInt(fd.get('start_counter'), 10),
            end_counter:   parseInt(fd.get('end_counter'), 10),
            stopped:       fd.get('stopped') ? 1 : 0,
            stop_reason:   fd.get('stop_reason') || null,
            quality_note:  fd.get('quality_note') || null,
          });
          okEl.textContent = `✅ Entry saved! Stitches: ${(result.stitches || 0).toLocaleString()}`;
          okEl.style.display = 'block';
          e.target.reset();
          e.target.querySelector('[name="date"]').value = today;
          Toast.show(`Entry saved! ${(result.stitches || 0).toLocaleString()} stitches`);
        } catch (err) {
          errEl.textContent = err.message;
          errEl.style.display = 'block';
        } finally {
          btn.disabled = false; btn.textContent = 'Save Entry';
        }
      });

    } catch (err) {
      container.innerHTML = `<div class="card"><p class="error-msg">${err.message}</p></div>`;
    }
  }
  return { render };
})();
