'use strict';
const { Router } = require('express');
const { verifyToken, requireRole, operatorSelf } = require('../middleware/auth');
const ctrl = require('../controllers/production');

const router = Router();
router.use(verifyToken);

router.get('/',              requireRole('owner','admin','supervisor','operator'), operatorSelf, ctrl.list);
router.get('/my',            requireRole('owner','admin','supervisor','operator'), ctrl.myEntries);
router.get('/shift-summary', requireRole('owner','admin','supervisor'), ctrl.shiftSummary);
router.get('/:id',           requireRole('owner','admin','supervisor','operator'), ctrl.get);
router.post('/',             requireRole('owner','admin','supervisor','operator'), ctrl.create);
router.put('/:id',           requireRole('owner','admin','supervisor'), ctrl.update);

module.exports = router;
