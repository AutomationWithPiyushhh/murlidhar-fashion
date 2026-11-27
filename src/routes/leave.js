'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/leave');

const router = Router();
router.use(verifyToken);

router.get('/',            requireRole('owner','admin','supervisor'), ctrl.list);
router.post('/',           requireRole('owner','admin','supervisor','operator'), ctrl.create);
router.put('/:id/review',  requireRole('owner','admin','supervisor'), ctrl.review);

module.exports = router;
