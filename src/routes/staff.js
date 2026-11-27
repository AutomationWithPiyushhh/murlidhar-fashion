'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/staff');

const router = Router();
router.use(verifyToken);

router.get('/',    requireRole('owner','admin'), ctrl.list);
router.get('/:id', requireRole('owner','admin'), ctrl.get);
router.post('/',   requireRole('owner','admin'), ctrl.create);
router.put('/:id', requireRole('owner','admin'), ctrl.update);

module.exports = router;
