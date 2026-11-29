'use strict';

require('dotenv').config();

const path    = require('path');
const express = require('express');
const cors    = require('cors');
const helmet  = require('helmet');
const rateLimit = require('express-rate-limit');

const { initDb } = require('./src/db/init');
const { seed } = require('./src/db/seed');
const { UPLOAD_DIR } = require('./src/middleware/upload');
const { startBot } = require('./src/bot/index');

// --- Route imports ---
const authRoutes       = require('./src/routes/auth');
const machinesRoutes   = require('./src/routes/machines');
const designsRoutes    = require('./src/routes/designs');
const partiesRoutes    = require('./src/routes/parties');
const ordersRoutes     = require('./src/routes/orders');
const productionRoutes = require('./src/routes/production');
const issuesRoutes     = require('./src/routes/issues');
const billingRoutes    = require('./src/routes/billing');
const paymentsRoutes   = require('./src/routes/payments');
const staffRoutes      = require('./src/routes/staff');
const attendanceRoutes = require('./src/routes/attendance');
const settingsRoutes   = require('./src/routes/settings');
const leaveRoutes      = require('./src/routes/leave');
const expensesRoutes   = require('./src/routes/expenses');
const importRoutes     = require('./src/routes/import');
const dashboardRoutes  = require('./src/routes/dashboard');

const PORT = parseInt(process.env.PORT || '3000', 10);
const PUBLIC_DIR = path.join(__dirname, 'public');
const UPLOADS_DIR = UPLOAD_DIR;

// Initialize and seed database (idempotent) before starting the server
initDb();
seed();

const app = express();

// --- Security middleware ---
app.use(helmet({
  contentSecurityPolicy: false, // Disabled for dev; enable in prod with proper config
}));

app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? process.env.BASE_URL
    : true,
  credentials: true,
}));

// --- Rate limiting ---
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many login attempts, please try again later.' },
});

app.use(limiter);

// --- Body parsing ---
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// --- Static files ---
app.use(express.static(PUBLIC_DIR));
app.use('/uploads', express.static(UPLOADS_DIR));

// --- API routes ---
app.use('/api/auth',       authLimiter, authRoutes);
app.use('/api/machines',   machinesRoutes);
app.use('/api/designs',    designsRoutes);
app.use('/api/parties',    partiesRoutes);
app.use('/api/orders',     ordersRoutes);
app.use('/api/production', productionRoutes);
app.use('/api/issues',     issuesRoutes);
app.use('/api/billing',    billingRoutes);
app.use('/api/payments',   paymentsRoutes);
app.use('/api/staff',      staffRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/settings',   settingsRoutes);
app.use('/api/leave',      leaveRoutes);
app.use('/api/expenses',   expensesRoutes);
app.use('/api/import',     importRoutes);
app.use('/api/dashboard',  dashboardRoutes);

// --- Telegram webhook endpoint (used in production) ---
app.post('/api/bot/webhook', (req, res) => {
  const { getBot } = require('./src/bot/index');
  const botInstance = getBot();
  if (botInstance) {
    botInstance.processUpdate(req.body);
  }
  res.sendStatus(200);
});

// --- Health check ---
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), env: process.env.NODE_ENV });
});

// --- SPA fallback: serve index.html for all non-API GET requests ---
app.get(/^(?!\/api).*$/, (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// --- Global error handler ---
app.use((err, req, res, next) => {
  console.error('[Server] Unhandled error:', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

// --- Start server ---
const server = app.listen(PORT, () => {
  console.log(`[Server] Murlidhar Fashion app listening on http://localhost:${PORT}`);
  console.log(`[Server] Environment: ${process.env.NODE_ENV || 'development'}`);
});

// --- Start Telegram bot ---
startBot();

// --- Graceful shutdown ---
function gracefulShutdown(signal) {
  console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);
  server.close(() => {
    console.log('[Server] HTTP server closed.');
    process.exit(0);
  });
  // Force exit after 10 seconds
  setTimeout(() => {
    console.error('[Server] Forced exit after timeout.');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT',  () => gracefulShutdown('SIGINT'));

process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught exception:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled promise rejection:', reason);
});

module.exports = app;
