const express = require('express');
const multer = require('multer');
const authenticateToken = require('../middleware/authMiddleware');
const controller = require('../controllers/profilePhotoController');
const { MAX_PROFILE_PHOTO_SIZE } = require('../services/profilePhotoService');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PROFILE_PHOTO_SIZE, files: 1 } }).single('photo');

// Image-specific upload errors; the app-wide handler's messages are written for manuscript PDFs.
function receivePhoto(req, res, next) {
  upload(req, res, error => {
    if (!error) return next();
    const message = error.code === 'LIMIT_FILE_SIZE' ? 'The photo must be 2 MB or smaller.' : 'Upload one JPEG, PNG or WebP image.';
    return res.status(400).json({ success: false, message });
  });
}

router.get('/', authenticateToken, controller.show);
router.put('/', authenticateToken, receivePhoto, controller.update);
router.delete('/', authenticateToken, controller.destroy);

module.exports = router;
