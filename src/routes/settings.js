'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/settings');

const router = Router();
router.use(verifyToken);

router.get('/',     requireRole('owner','admin','supervisor'), ctrl.list);
router.put('/:key', requireRole('owner','admin'), ctrl.update);

module.exports = router;
