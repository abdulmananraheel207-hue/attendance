const express = require('express');
const router = express.Router();
const { protect, anyAdmin } = require('../middleware/auth.middleware');
const { requirePerm } = require('../middleware/permissions');
const {
    applyLeave,
    getLeaveRequests,
    approveLeave,
    getLeaveBalance,
    updateLeaveBalance,
    getEmployeeBalanceDetail,
    resetLeaveBalance,
    runYearEndCarryForward  
} = require('../controllers/leaveController');

router.use(protect);

// Apply leave - employees and admins with permission
router.post('/apply', requirePerm('perm_leaves_apply'), applyLeave);

// Get leave requests - employees see own, admins need view permission
router.get('/requests', getLeaveRequests);

// Approve / reject - need approval permission
router.put('/requests/:id/process', anyAdmin, requirePerm('perm_leaves_approve'), approveLeave);

// Leave balance
router.get('/balance', getLeaveBalance);
router.get('/balance/:employee_id', getLeaveBalance);
router.post('/balance/reset', protect, anyAdmin, resetLeaveBalance);
// Update balance - need balance edit permission
router.put('/balance', anyAdmin, requirePerm('perm_leaves_balance_edit'), updateLeaveBalance);
router.get('/balance/detail', protect, anyAdmin, getEmployeeBalanceDetail);
module.exports = router;