// api.js - Fetch wrapper for Murlidhar Fashion app
'use strict';

const API = (() => {
  function getToken() {
    return localStorage.getItem('mf_token');
  }

  function setToken(token) {
    localStorage.setItem('mf_token', token);
  }

  function clearToken() {
    localStorage.removeItem('mf_token');
    localStorage.removeItem('mf_user');
  }

  function getUser() {
    try {
      return JSON.parse(localStorage.getItem('mf_user') || 'null');
    } catch { return null; }
  }

  function setUser(user) {
    localStorage.setItem('mf_user', JSON.stringify(user));
  }

  async function request(method, path, body, isFormData = false) {
    const token = getToken();
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (body && !isFormData) headers['Content-Type'] = 'application/json';

    const opts = { method, headers };
    if (body) {
      opts.body = isFormData ? body : JSON.stringify(body);
    }

    let res;
    try {
      res = await fetch(`/api${path}`, opts);
    } catch (err) {
      throw new Error('Network error. Please check your connection.');
    }

    if (res.status === 401) {
      clearToken();
      window.location.hash = '#/login';
      throw new Error('Session expired. Please login again.');
    }

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }

    return data;
  }

  return {
    getToken, setToken, clearToken, getUser, setUser,
    get:    (path)         => request('GET',    path),
    post:   (path, body)   => request('POST',   path, body),
    put:    (path, body)   => request('PUT',    path, body),
    del:    (path)         => request('DELETE', path),
    upload: (path, fd)     => request('POST',   path, fd, true),
  };
})();
