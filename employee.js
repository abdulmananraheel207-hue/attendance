const express = require('express');
const router = express.Router();
const {
    getAllEmployees, getEmployeeById, createEmployee,
    updateEmployee, deleteEmployee, getEmployeeProfile
} = require('../controllers/employeeController');
const { protect, anyAdmin } = require('../middleware/auth.middleware');
const { requirePerm } = require('../middleware/permissions');

router.get('/profile', protect, getEmployeeProfile);

// Apply granular permissions for sub-admins
router.get('/',     protect, anyAdmin, requirePerm('perm_employees_view'), getAllEmployees);
router.get('/:id',  protect, anyAdmin, requirePerm('perm_employees_view'), getEmployeeById);
router.post('/',    protect, anyAdmin, requirePerm('perm_employees_add'), createEmployee);
router.put('/:id',  protect, anyAdmin, requirePerm('perm_employees_edit'), updateEmployee);
router.delete('/:id', protect, anyAdmin, requirePerm('perm_employees_delete'), deleteEmployee);

module.exports = router;