'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getDb } = require('../db/init');

const JWT_SECRET = () => process.env.JWT_SECRET || 'change_me_in_production';
const JWT_EXPIRES_IN = '7d';

/**
 * POST /api/auth/login
 * Body: { username, password }
 * Returns: { token, user: { id, name, role } }
 */
async function login(req, res) {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const db = getDb();
    const user = db
      .prepare('SELECT id, name, role, username, password_hash, is_active FROM users WHERE username = ?')
      .get(username.trim().toLowerCase());

    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    if (!user.is_active) {
      return res.status(403).json({ error: 'Account is deactivated. Contact the owner.' });
    }

    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const payload = { id: user.id, name: user.name, role: user.role };
    const token = jwt.sign(payload, JWT_SECRET(), { expiresIn: JWT_EXPIRES_IN });

    return res.json({
      token,
      user: { id: user.id, name: user.name, role: user.role, username: user.username },
    });
  } catch (err) {
    console.error('[Auth] login error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * GET /api/auth/me
 * Requires: verifyToken middleware
 * Returns current user info
 */
function me(req, res) {
  const { id, name, role, username } = req.user;
  return res.json({ id, name, role, username });
}

/**
 * POST /api/auth/logout
 * JWT is stateless; invalidation is client-side.
 * Returns 200 OK.
 */
function logout(req, res) {
  return res.json({ message: 'Logged out successfully' });
}

module.exports = { login, me, logout };
