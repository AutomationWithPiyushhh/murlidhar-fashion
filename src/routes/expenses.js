'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/expenses');

const router = Router();
router.use(verifyToken);

router.get('/',    requireRole('owner','admin'), ctrl.list);
router.post('/',   requireRole('owner','admin'), ctrl.create);
router.put('/:id', requireRole('owner','admin'), ctrl.update);
router.delete('/:id', requireRole('owner','admin'), ctrl.remove);

module.exports = router;
