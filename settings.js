const express = require('express');
const router = express.Router();
const { getCompanySettings, updateCompanySettings } = require('../controllers/settingsController');
const { protect, anyAdmin } = require('../middleware/auth.middleware');
const { requirePerm } = require('../middleware/permissions');

router.get('/', protect, getCompanySettings);
router.put('/', protect, anyAdmin, requirePerm('perm_settings_manage'), updateCompanySettings);

module.exports = router;