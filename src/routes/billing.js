'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/billing');

const router = Router();
router.use(verifyToken);

router.get('/challans',         requireRole('owner','admin'), ctrl.listChallans);
router.get('/challans/:id',     requireRole('owner','admin'), ctrl.getChallan);
router.get('/challans/:id/pdf', requireRole('owner','admin'), ctrl.challanPdf);
router.post('/challans',        requireRole('owner','admin'), ctrl.createChallan);

router.get('/invoices',         requireRole('owner','admin'), ctrl.listInvoices);
router.get('/invoices/:id',     requireRole('owner','admin'), ctrl.getInvoice);
router.get('/invoices/:id/pdf', requireRole('owner','admin'), ctrl.invoicePdf);
router.post('/invoices',        requireRole('owner','admin'), ctrl.createInvoice);

module.exports = router;
