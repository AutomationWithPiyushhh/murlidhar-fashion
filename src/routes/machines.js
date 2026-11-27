'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/machines');

const router = Router();
router.use(verifyToken);

router.get('/',    requireRole('owner','admin','supervisor','operator'), ctrl.list);
router.get('/:id', requireRole('owner','admin','supervisor','operator'), ctrl.get);
router.post('/',   requireRole('owner','admin'), ctrl.create);
router.put('/:id', requireRole('owner','admin'), ctrl.update);

module.exports = router;
