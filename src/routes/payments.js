'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/payments');

const router = Router();
router.use(verifyToken);

router.get('/',                   requireRole('owner','admin'), ctrl.list);
router.get('/outstanding',        requireRole('owner','admin'), ctrl.outstanding);
router.post('/',                  requireRole('owner','admin'), ctrl.create);
router.get('/invoice/:invoiceId', requireRole('owner','admin'), ctrl.getByInvoice);

module.exports = router;
