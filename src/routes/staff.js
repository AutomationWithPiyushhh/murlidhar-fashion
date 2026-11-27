'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/staff');

const router = Router();
router.use(verifyToken);

router.get('/',              requireRole('owner','admin','supervisor'), ctrl.list);
router.get('/:id',           requireRole('owner','admin','supervisor'), ctrl.get);
router.post('/',             requireRole('owner','admin'), ctrl.create);
router.put('/:id',           requireRole('owner','admin'), ctrl.update);
router.get('/:id/link-code', requireRole('owner','admin'), ctrl.generateLinkCode);
router.post('/:id/unlink',   requireRole('owner','admin'), ctrl.unlink);

module.exports = router;
