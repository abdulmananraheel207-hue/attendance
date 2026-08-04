const express = require('express');
const router = express.Router();
const db = require('../../config/database');
const { protect, anyAdmin } = require('../middleware/auth.middleware');
const { getTodayDatePakistan } = require('../utils/timezone');

router.use(protect);
router.use(anyAdmin); // allows both super_admin and sub_admin

// Dashboard statistics
router.get('/dashboard-stats', async (req, res) => {
    try {
        // Total employees
        const [totalEmployees] = await db.query(
            'SELECT COUNT(*) as count FROM employees WHERE status = "active"'
        );

        // Today's attendance
        const today = getTodayDatePakistan();
        const [todayAttendance] = await db.query(
            `SELECT 
                COUNT(CASE WHEN status = 'present' THEN 1 END) as present,
                COUNT(CASE WHEN status = 'absent' THEN 1 END) as absent,
                COUNT(CASE WHEN status = 'late' THEN 1 END) as late
             FROM attendance WHERE date = ?`,
            [today]
        );

        // Pending leave requests
        const [pendingLeaves] = await db.query(
            'SELECT COUNT(*) as count FROM leave_requests WHERE status = "pending"'
        );

        // Monthly attendance trend
        const [monthlyTrend] = await db.query(`
            SELECT 
                DATE_FORMAT(date, '%Y-%m') as month,
                COUNT(CASE WHEN status = 'present' THEN 1 END) as present,
                COUNT(CASE WHEN status = 'absent' THEN 1 END) as absent,
                COUNT(CASE WHEN status = 'late' THEN 1 END) as late
            FROM attendance
            WHERE date >= DATE_SUB(CURRENT_DATE, INTERVAL 6 MONTH)
            GROUP BY DATE_FORMAT(date, '%Y-%m')
            ORDER BY month DESC
        `);

        res.json({
            success: true,
            data: {
                totalEmployees: totalEmployees[0].count,
                todayAttendance: todayAttendance[0],
                pendingLeaves: pendingLeaves[0].count,
                monthlyTrend
            }
        });
    } catch (error) {
        console.error('Dashboard stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching dashboard statistics'
        });
    }
});

module.exports = router;