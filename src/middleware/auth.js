'use strict';

const jwt = require('jsonwebtoken');
const { getDb } = require('../db/init');

/**
 * verifyToken - validates JWT from Authorization: Bearer <token>
 * Attaches decoded payload to req.user
 */
function verifyToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'change_me_in_production');
    // Fetch fresh user from DB to ensure they're still active
    const db = getDb();
    const user = db.prepare('SELECT id, name, role, username, is_active FROM users WHERE id = ?').get(decoded.id);
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'User not found or inactive' });
    }
    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    }
    return res.status(401).json({ error: 'Invalid token' });
  }
}

/**
 * requireRole(...roles) - middleware factory
 * Checks that req.user.role is one of the allowed roles
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${roles.join(' or ')}`,
      });
    }
    next();
  };
}

/**
 * operatorSelf - operator can only access their own data
 * Expects req.params.operatorId or req.query.operator_id
 * Owners, admins, supervisors bypass this check
 */
function operatorSelf(req, res, next) {
  const { role, id } = req.user;

  // Higher roles bypass the restriction
  if (role === 'owner' || role === 'admin' || role === 'supervisor') {
    return next();
  }

  // Operators can only access their own records
  if (role === 'operator') {
    const targetId =
      parseInt(req.params.operatorId, 10) ||
      parseInt(req.query.operator_id, 10) ||
      parseInt(req.body && req.body.operator_id, 10);

    // If no specific target, inject self filter and continue
    if (!targetId) {
      req.query.operator_id = id;
      return next();
    }

    if (targetId !== id) {
      return res.status(403).json({ error: 'Operators can only access their own records' });
    }
  }
  next();
}

module.exports = { verifyToken, requireRole, operatorSelf };
