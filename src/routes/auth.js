'use strict';

const { Router } = require('express');
const { login, me, logout } = require('../controllers/auth');
const { verifyToken } = require('../middleware/auth');

const router = Router();

// POST /api/auth/login
router.post('/login', login);

// GET /api/auth/me - requires valid JWT
router.get('/me', verifyToken, me);

// POST /api/auth/logout - client-side, just returns 200
router.post('/logout', verifyToken, logout);

module.exports = router;
