const express = require('express');
const router  = express.Router();
const {
  getSubAdmins,
  getSubAdminById,
  createSubAdmin,
  updateSubAdmin,
  deleteSubAdmin,
  getMyPermissions,
} = require('../controllers/subAdminController');

const { protect, adminOnly } = require('../middleware/auth.middleware');

// All routes require a valid token
router.use(protect);

// Sub-admin fetches their own permissions after login (no adminOnly needed)
router.get('/my-permissions', getMyPermissions);

// Everything below is super_admin only
router.get('/',       adminOnly, getSubAdmins);
router.get('/:id',    adminOnly, getSubAdminById);
router.post('/',      adminOnly, createSubAdmin);
router.put('/:id',    adminOnly, updateSubAdmin);
router.delete('/:id', adminOnly, deleteSubAdmin);

module.exports = router;