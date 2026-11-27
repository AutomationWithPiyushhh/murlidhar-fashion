// pages/attendance.js
'use strict';

const AttendancePage = (() => {
  let selectedDate = new Date().toISOString().slice(0, 10);
  let selectedMonth = new Date().toISOString().slice(0, 7);

  async function render(container) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div> Loading...</div>`;
    try {
      const [summary, monthly, settings, leaves] = await Promise.all([
        API.get(`/attendance/summary?date=${selectedDate}`),
        API.get(`/attendance/monthly?month=${selectedMonth}`),
        API.get('/settings'),
        API.get('/leave'),
      ]);

      const rows = summary.records.map(r => {
        const status = r.status || 'unmarked';
        const badgeClass = status === 'present' ? 'badge-approved'
          : (status === 'absent' ? 'badge-absent' : 'badge-pending');
        return `
          <tr>
            <td>
              <strong>${r.name}</strong>
              ${r.override_shift ? `<br><small style="color:var(--primary)">Override: ${r.override_shift}</small>` : ''}
            </td>
            <td>${r.shift === 'night' ? '🌙 Night' : '☀️ Day'}</td>
            <td><span class="badge ${badgeClass}">${status.replace('_', ' ')}</span></td>
            <td>${r.source || '—'}</td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-sm btn-primary mark-att-btn" data-staff="${r.staff_id}" data-shift="${r.shift}" data-status="present">Present</button>
                <button class="btn btn-sm btn-danger mark-att-btn" data-staff="${r.staff_id}" data-shift="${r.shift}" data-status="absent">Absent</button>
                <button class="btn btn-sm btn-outline override-shift-btn" data-staff="${r.staff_id}" data-next="${r.shift === 'day' ? 'night' : 'day'}">
                  Move to ${r.shift === 'day' ? 'Night' : 'Day'}
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');

      const monthlyRows = (monthly.staff || []).map(s => `
        <tr>
          <td><strong>${s.name}</strong> (${s.role.replace('_', ' ')})</td>
          <td>${s.shift}</td>
          <td><strong>${s.present_days}</strong></td>
          <td>${s.absent_days}</td>
          <td>${s.no_response_days}</td>
          <td>₹${Number(s.salary || 0).toLocaleString()}</td>
        </tr>
      `).join('');

      const leaveRows = (leaves || []).slice(0, 15).map(l => `
        <tr>
          <td><strong>${l.staff_name}</strong></td>
          <td>${l.dates}</td>
          <td>${l.note || '—'}</td>
          <td><span class="badge badge-${l.status === 'approved' ? 'approved' : (l.status === 'rejected' ? 'absent' : 'pending')}">${l.status}</span></td>
          <td>
            ${l.status === 'pending' ? `
              <button class="btn btn-sm btn-primary leave-review-btn" data-id="${l.id}" data-status="approved">Approve</button>
              <button class="btn btn-sm btn-danger leave-review-btn" data-id="${l.id}" data-status="rejected">Reject</button>
            ` : (l.reviewed_by_name || '—')}
          </td>
        </tr>
      `).join('');

      container.innerHTML = `
        <div class="page-header">
          <h1 class="page-heading">📅 Attendance</h1>
          <input type="date" id="att-date" value="${selectedDate}" style="padding:8px;border:2px solid var(--border);border-radius:8px">
        </div>

        <div class="card">
          <div class="card-title">Daily Roster & Attendance (${selectedDate})</div>
          <div class="table-wrap"><table>
            <thead><tr><th>Name</th><th>Shift</th><th>Status</th><th>Source</th><th>Manual / Override</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="5" style="text-align:center">No active staff</td></tr>'}</tbody>
          </table></div>
        </div>

        <div class="card">
          <div class="card-title">⏰ Telegram Bot Schedule (Asia/Kolkata)</div>
          <form id="att-settings-form" style="display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap;">
            <div class="form-group" style="margin-bottom:0;">
              <label>Day Shift Prompt</label>
              <input type="time" id="day-time-input" value="${settings.attendance_day_time || '09:00'}" class="input-large">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Night Shift Prompt</label>
              <input type="time" id="night-time-input" value="${settings.attendance_night_time || '21:00'}" class="input-large">
            </div>
            <button type="submit" class="btn btn-primary btn-large">Save Times</button>
          </form>
        </div>

        <div class="card">
          <div class="card-title" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <span>📊 Monthly Summary (${selectedMonth})</span>
            <input type="month" id="att-month" value="${selectedMonth}" style="padding:6px;border:2px solid var(--border);border-radius:8px">
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Staff</th><th>Shift</th><th>Present</th><th>Absent</th><th>No Response</th><th>Fixed Salary</th></tr></thead>
            <tbody>${monthlyRows || '<tr><td colspan="6" style="text-align:center">No data</td></tr>'}</tbody>
          </table></div>
        </div>

        <div class="card">
          <div class="card-title">🏖️ Leave Requests</div>
          <div class="table-wrap"><table>
            <thead><tr><th>Staff</th><th>Dates</th><th>Note</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${leaveRows || '<tr><td colspan="5" style="text-align:center">No leave requests</td></tr>'}</tbody>
          </table></div>
        </div>
      `;

      container.querySelector('#att-date')?.addEventListener('change', (e) => {
        selectedDate = e.target.value;
        render(container);
      });

      container.querySelector('#att-month')?.addEventListener('change', (e) => {
        selectedMonth = e.target.value;
        render(container);
      });

      container.querySelectorAll('.mark-att-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          try {
            await API.post('/attendance', {
              staff_id: parseInt(btn.dataset.staff, 10),
              date: selectedDate,
              shift: btn.dataset.shift,
              status: btn.dataset.status,
            });
            Toast.show(`Marked ${btn.dataset.status}`);
            render(container);
          } catch (err) {
            Toast.show(err.message);
          }
        });
      });

      container.querySelectorAll('.override-shift-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          try {
            await API.post('/attendance/overrides', {
              staff_id: parseInt(btn.dataset.staff, 10),
              date: selectedDate,
              shift: btn.dataset.next,
            });
            Toast.show(`Moved to ${btn.dataset.next} shift for ${selectedDate}`);
            render(container);
          } catch (err) {
            Toast.show(err.message);
          }
        });
      });

      container.querySelector('#att-settings-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await Promise.all([
            API.put('/settings/attendance_day_time', { value: document.getElementById('day-time-input').value }),
            API.put('/settings/attendance_night_time', { value: document.getElementById('night-time-input').value }),
          ]);
          Toast.show('Bot attendance times saved!');
        } catch (err) {
          Toast.show(err.message);
        }
      });

      container.querySelectorAll('.leave-review-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          try {
            await API.put(`/leave/${btn.dataset.id}/review`, { status: btn.dataset.status });
            Toast.show(`Leave ${btn.dataset.status}`);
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

  return { render };
})();
