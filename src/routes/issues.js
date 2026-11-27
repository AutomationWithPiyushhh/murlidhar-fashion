'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const { upload, handleUploadError } = require('../middleware/upload');
const ctrl = require('../controllers/issues');

const router = Router();
router.use(verifyToken);

router.get('/',            requireRole('owner','admin','supervisor','operator'), ctrl.list);
router.post('/',           requireRole('owner','admin','supervisor','operator'), upload.single('photo'), handleUploadError, ctrl.create);
router.put('/:id/resolve', requireRole('owner','admin','supervisor'), ctrl.resolve);

module.exports = router;
