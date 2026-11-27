'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/dashboard');

const router = Router();
router.use(verifyToken);

router.get('/',         requireRole('owner','admin','supervisor'), ctrl.getDashboard);
router.get('/owner',    requireRole('owner','admin','supervisor'), ctrl.getDashboard);
router.get('/operator', requireRole('owner','admin','supervisor','operator'), ctrl.getOperatorDashboard);

module.exports = router;
