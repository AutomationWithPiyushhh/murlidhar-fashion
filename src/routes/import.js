'use strict';
const { Router } = require('express');
const multer = require('multer');
const { verifyToken, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/import');

const uploadSpreadsheet = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const name = (file.originalname || '').toLowerCase();
    if (name.endsWith('.csv') || name.endsWith('.xlsx') || name.endsWith('.xls')) {
      cb(null, true);
    } else {
      cb(new Error('Only .csv, .xlsx, or .xls files are allowed'), false);
    }
  },
});

const router = Router();
router.use(verifyToken);

router.post('/parties',  requireRole('owner','admin'), uploadSpreadsheet.single('file'), ctrl.importParties);
router.post('/designs',  requireRole('owner','admin'), uploadSpreadsheet.single('file'), ctrl.importDesigns);
router.post('/orders',   requireRole('owner','admin'), uploadSpreadsheet.single('file'), ctrl.importOrders);
router.post('/payments', requireRole('owner','admin'), uploadSpreadsheet.single('file'), ctrl.importPayments);

module.exports = router;
