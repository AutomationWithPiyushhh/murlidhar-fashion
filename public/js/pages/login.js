// pages/login.js
'use strict';

const LoginPage = (() => {
  function render() {
    const form = document.getElementById('login-form');
    const btn  = document.getElementById('login-btn');
    const errEl = document.getElementById('login-error');

    if (!form) return;

    // Remove old listener if any
    const newForm = form.cloneNode(true);
    form.parentNode.replaceChild(newForm, form);

    newForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = document.getElementById('login-username').value.trim();
      const password = document.getElementById('login-password').value;

      document.getElementById('login-error').style.display = 'none';
      const submitBtn = newForm.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Logging in...';

      try {
        const data = await API.post('/auth/login', { username, password });
        API.setToken(data.token);
        API.setUser(data.user);

        // Set nav user and rebuild sidebar
        document.getElementById('nav-user-name').textContent = data.user.name;
        // buildSidebar is in app.js scope
        if (typeof buildSidebar === 'function') buildSidebar(data.user);

        // Redirect based on role
        const dest = data.user.role === 'operator' ? '#/production' : '#/dashboard';
        window.location.hash = dest;
      } catch (err) {
        const errDiv = document.getElementById('login-error');
        errDiv.textContent = err.message;
        errDiv.style.display = 'block';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Login';
      }
    });
  }

  return { render };
})();
