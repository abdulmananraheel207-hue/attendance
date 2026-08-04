const express = require('express');
const router = express.Router();
const {
    markAttendance,
    getAttendanceLogs,
    getAttendanceStats,
    getTodayAttendance,
    getTodayAttendanceStatus,
    markCheckout,
    getEmployeeWorkingDays,
    checkWorkingDay,
    calculateDailyHours,
    getDailyHours,
    getMonthlyHoursSummary,
    updateMonthlyHoursTarget,
    getMyMonthlyHours,
    getLateStats,
    getLateProofImage  // ← ADD THIS IMPORT
} = require('../controllers/attendanceController');
const upload = require('../middleware/upload');
const { protect, anyAdmin } = require('../middleware/auth.middleware');
const { requirePerm } = require('../middleware/permissions');

// Mark attendance with optional image upload
router.post('/', protect, upload.single('late_proof_image'), markAttendance);

router.get('/logs', protect, getAttendanceLogs);
router.get('/stats', protect, anyAdmin, requirePerm('perm_attendance_view'), getAttendanceStats);
router.get('/today', protect, anyAdmin, requirePerm('perm_attendance_view'), getTodayAttendance);
router.get('/today-status/:employee_id', protect, getTodayAttendanceStatus);
router.post('/checkout', protect, markCheckout);
router.get('/working-days/:employee_id', protect, getEmployeeWorkingDays);
router.get('/check-working-day/:employee_id', protect, checkWorkingDay);
router.get('/late-stats', protect, getLateStats);

// Working Hours routes
router.post('/hours/calculate', protect, calculateDailyHours);
router.get('/hours/daily', protect, getDailyHours);
router.get('/hours/monthly-summary', protect, anyAdmin, getMonthlyHoursSummary);
router.put('/hours/monthly-target', protect, anyAdmin, updateMonthlyHoursTarget);
router.get('/hours/my-monthly', protect, getMyMonthlyHours);

// Late proof image
router.get('/late-proof/:id', protect, getLateProofImage);

module.exports = router;