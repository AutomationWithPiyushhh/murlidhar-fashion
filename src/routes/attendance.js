'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/attendance');

const router = Router();
router.use(verifyToken);

router.get('/',             requireRole('owner','admin','supervisor'), ctrl.list);
router.post('/',            requireRole('owner','admin','supervisor'), ctrl.upsert);
router.get('/summary',      requireRole('owner','admin','supervisor'), ctrl.summary);
router.get('/daily-report', requireRole('owner','admin','supervisor'), ctrl.dailyReport);
router.get('/monthly',      requireRole('owner','admin','supervisor'), ctrl.monthly);
router.get('/overrides',    requireRole('owner','admin','supervisor'), ctrl.listOverrides);
router.post('/overrides',   requireRole('owner','admin'), ctrl.setOverride);

module.exports = router;
