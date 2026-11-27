// app.js - Main SPA router and app bootstrap
'use strict';

// ===== Toast utility =====
const Toast = (() => {
  let el;
  let timer;
  function init() {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  function show(msg, duration = 3000) {
    if (!el) init();
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(timer);
    timer = setTimeout(() => { el.style.display = 'none'; }, duration);
  }
  return { show };
})();

// ===== Role-based nav config =====
const NAV_ITEMS = [
  { icon: '📊', label: 'Dashboard',  hash: '#/dashboard',  roles: ['owner','admin','supervisor','operator'] },
  { icon: '📦', label: 'Orders',     hash: '#/orders',     roles: ['owner','admin','supervisor'] },
  { icon: '⚙️', label: 'Production', hash: '#/production', roles: ['owner','admin','supervisor','operator'] },
  { icon: '🏭', label: 'Machines',   hash: '#/machines',   roles: ['owner','admin','supervisor'] },
  { icon: '🎨', label: 'Designs',    hash: '#/designs',    roles: ['owner','admin','supervisor'] },
  { icon: '🏢', label: 'Parties',    hash: '#/parties',    roles: ['owner','admin'] },
  { icon: '🧾', label: 'Billing',    hash: '#/billing',    roles: ['owner','admin'] },
  { icon: '💳', label: 'Payments',   hash: '#/payments',   roles: ['owner','admin'] },
  { icon: '👥', label: 'Staff',      hash: '#/staff',      roles: ['owner','admin'] },
  { icon: '📅', label: 'Attendance', hash: '#/attendance', roles: ['owner','admin','supervisor'] },
  { icon: '💰', label: 'Expenses',   hash: '#/expenses',   roles: ['owner','admin'] },
  { icon: '📥', label: 'Import',     hash: '#/import',     roles: ['owner','admin'] },
];

// ===== Page registry =====
const PAGES = {
  '/login':      typeof LoginPage     !== 'undefined' ? LoginPage     : null,
  '/dashboard':  typeof DashboardPage !== 'undefined' ? DashboardPage : null,
  '/machines':   typeof MachinesPage  !== 'undefined' ? MachinesPage  : null,
  '/designs':    typeof DesignsPage   !== 'undefined' ? DesignsPage   : null,
  '/parties':    typeof PartiesPage   !== 'undefined' ? PartiesPage   : null,
  '/orders':     typeof OrdersPage    !== 'undefined' ? OrdersPage    : null,
  '/production': typeof ProductionPage!== 'undefined' ? ProductionPage: null,
  '/billing':    typeof BillingPage   !== 'undefined' ? BillingPage   : null,
  '/payments':   typeof PaymentsPage  !== 'undefined' ? PaymentsPage  : null,
  '/staff':      typeof StaffPage     !== 'undefined' ? StaffPage     : null,
  '/attendance': typeof AttendancePage!== 'undefined' ? AttendancePage: null,
  '/expenses':   typeof ExpensesPage  !== 'undefined' ? ExpensesPage  : null,
  '/import':     typeof ImportPage    !== 'undefined' ? ImportPage    : null,
};

// ===== Sidebar =====
function buildSidebar(user) {
  const nav = document.getElementById('sidebar-nav');
  if (!nav) return;
  nav.innerHTML = '';
  NAV_ITEMS.filter(item => item.roles.includes(user.role)).forEach(item => {
    const btn = document.createElement('button');
    btn.className = 'sidebar-link';
    btn.dataset.hash = item.hash;
    btn.innerHTML = `<span class="sidebar-icon">${item.icon}</span><span>${item.label}</span>`;
    btn.addEventListener('click', () => {
      window.location.hash = item.hash;
      closeSidebar();
    });
    nav.appendChild(btn);
  });
  // Logout
  const divider = document.createElement('div');
  divider.className = 'sidebar-divider';
  nav.appendChild(divider);
  const logoutBtn = document.createElement('button');
  logoutBtn.className = 'sidebar-link';
  logoutBtn.innerHTML = `<span class="sidebar-icon">🚪</span><span>Logout</span>`;
  logoutBtn.addEventListener('click', logout);
  nav.appendChild(logoutBtn);
}

function updateActiveNav(route) {
  document.querySelectorAll('.sidebar-link').forEach(el => {
    el.classList.toggle('active', el.dataset.hash === `#${route}`);
  });
}

function openSidebar() {
  document.getElementById('sidebar')?.classList.add('open');
  document.getElementById('sidebar-overlay')?.classList.add('show');
}

function closeSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-overlay')?.classList.remove('show');
}

// ===== Auth =====
function logout() {
  API.clearToken();
  window.location.hash = '#/login';
  showPage('login');
}

// ===== View switching =====
function showPage(name) {
  document.getElementById('app-loading').style.display = 'none';
  if (name === 'login') {
    document.getElementById('page-login').style.display = '';
    document.getElementById('app-shell').style.display = 'none';
  } else {
    document.getElementById('page-login').style.display = 'none';
    document.getElementById('app-shell').style.display = '';
  }
}

// ===== Router =====
async function router() {
  const hash = window.location.hash || '#/dashboard';
  const route = hash.startsWith('#') ? hash.slice(1) : hash;
  const path = route.split('?')[0];

  const user = API.getUser();

  // Not logged in
  if (!user || !API.getToken()) {
    if (path !== '/login') {
      window.location.hash = '#/login';
      return;
    }
    showPage('login');
    LoginPage && LoginPage.render();
    return;
  }

  // Operator role restriction
  if (user.role === 'operator' && !['/dashboard', '/production'].includes(path)) {
    window.location.hash = '#/production';
    return;
  }

  showPage('app');
  updateActiveNav(path);

  // Set nav title
  const item = NAV_ITEMS.find(n => n.hash === `#${path}`);
  document.getElementById('nav-title').textContent = item ? item.label : 'Murlidhar Fashion';

  // Render page
  const content = document.getElementById('main-content');
  const PageModule = PAGES[path];
  if (PageModule && typeof PageModule.render === 'function') {
    content.innerHTML = '';
    try {
      await PageModule.render(content, user);
    } catch (err) {
      content.innerHTML = `<div class="card"><p class="error-msg">Error loading page: ${err.message}</p></div>`;
    }
  } else {
    content.innerHTML = `<div class="card"><div class="empty-state"><div class="empty-state-icon">🚧</div><p class="empty-state-text">Page "${path}" coming in next phase.</p></div></div>`;
  }
}

// ===== Init =====
async function init() {
  // Wire sidebar toggle
  document.getElementById('menu-toggle')?.addEventListener('click', openSidebar);
  document.getElementById('sidebar-close')?.addEventListener('click', closeSidebar);
  document.getElementById('sidebar-overlay')?.addEventListener('click', closeSidebar);
  document.getElementById('logout-btn')?.addEventListener('click', logout);

  // Check session
  const token = API.getToken();
  const user   = API.getUser();

  if (token && user) {
    // Verify token is still valid
    try {
      const freshUser = await API.get('/auth/me');
      API.setUser(freshUser);
      document.getElementById('nav-user-name').textContent = freshUser.name;
      buildSidebar(freshUser);
    } catch {
      API.clearToken();
    }
  }

  // Register service worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(console.error);
  }

  // Start routing
  window.addEventListener('hashchange', router);
  router();
}

document.addEventListener('DOMContentLoaded', init);
