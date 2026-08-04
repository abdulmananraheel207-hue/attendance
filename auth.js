const express = require('express');
const router = express.Router();
const { login, logout, getCurrentUser, changePassword } = require('../controllers/authController');
const { protect } = require('../middleware/auth.middleware');

router.post('/login', login);
router.post('/logout', protect, logout);
router.get('/me', protect, getCurrentUser);
router.put('/change-password', protect, changePassword);

module.exports = router;