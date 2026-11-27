'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const { upload, handleUploadError } = require('../middleware/upload');
const { getDb } = require('../db/init');

const router = Router();
router.use(verifyToken);

// POST /api/import/csv-production  - import production entries from CSV
router.post('/csv-production', requireRole('owner','admin'), upload.single('file'), handleUploadError, (req, res) => {
  res.json({ message: 'CSV import endpoint ready. Full implementation in Phase 2.' });
});

// POST /api/import/xlsx-orders - import orders from Excel
router.post('/xlsx-orders', requireRole('owner','admin'), upload.single('file'), handleUploadError, (req, res) => {
  res.json({ message: 'XLSX import endpoint ready. Full implementation in Phase 2.' });
});

module.exports = router;
