// pages/import.js
'use strict';

const ImportPage = (() => {
  function render(container) {
    container.innerHTML = `
      <div class="page-header"><h1 class="page-heading">📥 Import Data</h1></div>
      <div class="card">
        <div class="card-title">Import Production (CSV)</div>
        <p style="color:var(--text-secondary);margin-bottom:12px;font-size:14px">
          Upload a CSV with columns: order_id, machine_id, operator_id, shift, date, start_counter, end_counter
        </p>
        <form id="import-prod-form">
          <div class="form-group">
            <input type="file" name="file" accept=".csv" required>
          </div>
          <div id="import-prod-msg"></div>
          <button class="btn btn-primary" type="submit">Upload CSV</button>
        </form>
      </div>
      <div class="card">
        <div class="card-title">Import Orders (Excel)</div>
        <p style="color:var(--text-secondary);margin-bottom:12px;font-size:14px">
          Upload an XLSX file with order data.
        </p>
        <form id="import-orders-form">
          <div class="form-group">
            <input type="file" name="file" accept=".xlsx,.xls" required>
          </div>
          <div id="import-orders-msg"></div>
          <button class="btn btn-primary" type="submit">Upload Excel</button>
        </form>
      </div>
    `;

    container.querySelector('#import-prod-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const msgEl = container.querySelector('#import-prod-msg');
      try {
        const result = await API.upload('/import/csv-production', fd);
        msgEl.innerHTML = `<div class="success-msg">${result.message}</div>`;
      } catch (err) {
        msgEl.innerHTML = `<div class="error-msg">${err.message}</div>`;
      }
    });

    container.querySelector('#import-orders-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const msgEl = container.querySelector('#import-orders-msg');
      try {
        const result = await API.upload('/import/xlsx-orders', fd);
        msgEl.innerHTML = `<div class="success-msg">${result.message}</div>`;
      } catch (err) {
        msgEl.innerHTML = `<div class="error-msg">${err.message}</div>`;
      }
    });
  }
  return { render };
})();
