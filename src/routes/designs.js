'use strict';
const { Router } = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const { upload, handleUploadError } = require('../middleware/upload');
const ctrl = require('../controllers/designs');

const router = Router();
router.use(verifyToken);

router.get('/',              requireRole('owner','admin','supervisor','operator'), ctrl.list);
router.get('/:id',           requireRole('owner','admin','supervisor','operator'), ctrl.get);
router.post('/',             requireRole('owner','admin','supervisor'), upload.single('image'), handleUploadError, ctrl.create);
router.put('/:id',           requireRole('owner','admin','supervisor'), upload.single('image'), handleUploadError, ctrl.update);
router.post('/:id/image',    requireRole('owner','admin','supervisor'), upload.single('image'), handleUploadError, ctrl.uploadImage);
router.put('/:id/approval',  requireRole('owner','admin','supervisor'), ctrl.updateApproval);

module.exports = router;
