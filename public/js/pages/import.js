// pages/import.js
'use strict';

const ImportPage = (() => {
  const TEMPLATES = {
    parties: {
      filename: 'parties_template.csv',
      content: 'name,gstin,address,payment_terms_days\nSample Textiles Pvt Ltd,24AABCS1234F1Z5,"Ring Road, Surat, Gujarat",65\n',
    },
    designs: {
      filename: 'designs_template.csv',
      content: 'name,stitch_count,default_rate,has_sequin,approval_status,notes\nLotus Border,6200,0.60,yes,approved,Sample approved on WhatsApp\n',
    },
    orders: {
      filename: 'orders_template.csv',
      content: 'party_name,design_name,quantity_pieces,than_received,rate_per_1000,thread_charge,due_date,status\nTextile Exports Pvt Ltd,Flower Border,96,4,0.60,250,2026-12-20,received\n',
    },
    payments: {
      filename: 'payments_template.csv',
      content: 'invoice_number,amount,payment_date,notes\nINV-2026-0001,1500,2026-11-27,NEFT Ref 12345\n',
    },
  };

  function downloadTemplate(key) {
    const tpl = TEMPLATES[key];
    if (!tpl) return;
    const blob = new Blob([tpl.content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = tpl.filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function renderCard(key, title, colsDesc) {
    return `
      <div class="card">
        <div class="card-title" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <span>${title}</span>
          <button type="button" class="btn btn-sm btn-outline dl-tpl-btn" data-tpl="${key}">⬇️ Sample CSV</button>
        </div>
        <p style="color:var(--text-secondary);margin-bottom:12px;font-size:13px;">
          Columns: <code>${colsDesc}</code> (.csv, .xlsx, .xls)
        </p>
        <form class="import-form" data-endpoint="/import/${key}">
          <div class="form-group">
            <input type="file" name="file" accept=".csv,.xlsx,.xls" required>
          </div>
          <div class="import-result"></div>
          <button class="btn btn-primary btn-large" type="submit">Upload & Import</button>
        </form>
      </div>
    `;
  }

  function render(container) {
    container.innerHTML = `
      <div class="page-header"><h1 class="page-heading">📥 Import Data</h1></div>
      ${renderCard('parties', '1. Party List', 'name, gstin, address, payment_terms_days')}
      ${renderCard('designs', '2. Design List', 'name, stitch_count, default_rate, has_sequin, approval_status, notes')}
      ${renderCard('orders', '3. Old Orders', 'party_name, design_name, quantity_pieces, than_received, rate_per_1000, thread_charge, due_date, status')}
      ${renderCard('payments', '4. Old Payments', 'invoice_number, amount, payment_date, notes')}
    `;

    container.querySelectorAll('.dl-tpl-btn').forEach(btn => {
      btn.addEventListener('click', () => downloadTemplate(btn.dataset.tpl));
    });

    container.querySelectorAll('.import-form').forEach(form => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const resEl = form.querySelector('.import-result');
        const btn = form.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.textContent = 'Importing...';
        resEl.innerHTML = '';

        try {
          const result = await API.upload(form.dataset.endpoint, fd);
          const errList = (result.errors || []).length
            ? `<ul style="margin-top:6px;font-size:12px;">${result.errors.map(er => `<li>Row ${er.row}: ${er.error}</li>`).join('')}</ul>`
            : '';
          resEl.innerHTML = `<div class="success-msg">${result.message}${errList}</div>`;
          Toast.show(`Imported ${result.imported} rows`);
          form.reset();
        } catch (err) {
          resEl.innerHTML = `<div class="error-msg">${err.message}</div>`;
        } finally {
          btn.disabled = false;
          btn.textContent = 'Upload & Import';
        }
      });
    });
  }

  return { render };
})();
