'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/orders');

const router = Router();
router.use(verifyToken);

router.get('/',                       requireRole('owner','admin','supervisor','operator'), ctrl.list);
router.get('/:id',                    requireRole('owner','admin','supervisor'), ctrl.get);
router.get('/:id/production-summary', requireRole('owner','admin','supervisor'), ctrl.productionSummary);
router.post('/',                      requireRole('owner','admin'), ctrl.create);
router.put('/:id',                    requireRole('owner','admin'), ctrl.update);
router.put('/:id/status',             requireRole('owner','admin','supervisor'), ctrl.updateStatus);

module.exports = router;
