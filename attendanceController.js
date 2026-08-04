const db = require('../../config/database');
const { getDayNamePakistan, getCurrentTimePakistan, getTodayDatePakistan } = require('../utils/timezone');

const VALID_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const FULL_TIME_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

// ✅ FIX Issue 4: shared robust parser — handles JSON array, JSON string,
//    comma-separated string, AND bare single-day strings like "thursday"
const parseWorkingDays = (workingDays) => {
    if (!workingDays) return null;

    if (Array.isArray(workingDays)) {
        return workingDays.map(d => d.trim().toLowerCase()).filter(d => d);
    }

    if (typeof workingDays === 'string') {
        const trimmed = workingDays.trim();

        try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) {
                return parsed.map(d => String(d).trim().toLowerCase()).filter(d => d);
            }
            if (typeof parsed === 'string') {
                // JSON-encoded comma-separated: '"thursday,friday"'
                return parsed.split(',').map(d => d.trim().toLowerCase()).filter(d => d);
            }
        } catch {
            // Not valid JSON
        }

        // Plain comma-separated: "thursday,friday"
        if (trimmed.includes(',')) {
            return trimmed.split(',').map(d => d.trim().toLowerCase()).filter(d => d);
        }

        // Single bare day name: "thursday"
        const single = trimmed.toLowerCase();
        if (VALID_DAYS.includes(single)) return [single];
    }

    return null;
};

// Helper: Get employee's effective working days
const getEffectiveWorkingDays = async (employeeId) => {
    const [employees] = await db.query(
        'SELECT employee_type, working_days FROM employees WHERE id = ?',
        [employeeId]
    );

    if (employees.length === 0) return null;

    const emp = employees[0];

    // Full-time or no working_days stored → Mon-Fri
    if (emp.employee_type === 'full_time' || !emp.working_days) {
        return FULL_TIME_DAYS;
    }

    const parsed = parseWorkingDays(emp.working_days);
    return parsed || FULL_TIME_DAYS;
};

// Helper: Check if today is a working day for the employee
const isWorkingDay = async (employeeId) => {
    const workingDays = await getEffectiveWorkingDays(employeeId);
    if (!workingDays) return true; // If employee not found, allow (will fail on DB constraint)

    const todayDay = getDayNamePakistan();

    return workingDays.map(d => d.toLowerCase()).includes(todayDay);
};

const markAttendance = async (req, res) => {
    try {
        const { employee_id, date, status, late_reason } = req.body;
        const lateProofImage = req.file ? req.file.path : null;
        const lateProofPublicId = req.file ? req.file.filename : null;

        if (!employee_id || !date || !status) {
            return res.status(400).json({
                success: false,
                message: 'employee_id, date, and status are required'
            });
        }

        const validStatuses = ['present', 'absent', 'late'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid status. Use: present, absent, or late'
            });
        }

        // Check if user is employee and can only mark their own attendance
        if (req.user.role === 'employee') {
            const [employees] = await db.query('SELECT id FROM employees WHERE user_id = ?', [req.user.id]);
            if (employees.length === 0 || employees[0].id !== parseInt(employee_id)) {
                return res.status(403).json({ success: false, message: 'You can only mark your own attendance' });
            }
        }

        // Check if today is a working day
        const workingDay = await isWorkingDay(employee_id);
        if (!workingDay) {
            const workingDays = await getEffectiveWorkingDays(employee_id);
            return res.status(400).json({
                success: false,
                message: `Today is not a working day. Working days: ${workingDays.join(', ')}`,
                is_non_working_day: true
            });
        }

        // Check if employee is on approved leave for today
        const [approvedLeaves] = await db.query(
            `SELECT id, leave_type FROM leave_requests 
             WHERE employee_id = ? 
               AND status = 'approved' 
               AND ? BETWEEN start_date AND end_date`,
            [employee_id, date]
        );

        if (approvedLeaves.length > 0) {
            return res.status(400).json({
                success: false,
                message: `You are on approved ${approvedLeaves[0].leave_type} leave today. Cannot mark attendance.`,
                on_leave: true,
                leave_type: approvedLeaves[0].leave_type
            });
        }

        // Get current time FIRST
        const currentTime = getCurrentTimePakistan();
        const currentTimeStr = currentTime.substring(0, 5);

        // Get company settings ONCE
        const settings = await getCompanySettingsHelper();
        
        // Block check-in after office end time (only if it's configured — no restriction otherwise)
        const officeEndTime = settings.office_end_time;
        if (officeEndTime) {
            const officeEndStr = officeEndTime.substring(0, 5);

            if (currentTimeStr > officeEndStr) {
                return res.status(400).json({
                    success: false,
                    message: `Office hours have ended (${officeEndStr}). You cannot mark attendance now. Please contact your administrator.`,
                    office_ended: true,
                    office_end_time: officeEndStr
                });
            }
        }

        // Check if attendance already exists for today
        const [existing] = await db.query(
            'SELECT id, status, check_in_time FROM attendance WHERE employee_id = ? AND date = ?',
            [employee_id, date]
        );

        if (existing.length > 0) {
            return res.status(400).json({
                success: false,
                message: `Attendance already marked at ${existing[0].check_in_time || 'earlier'}`,
                already_marked: true
            });
        }

        // Get dynamic late threshold from settings
        const threshold = settings.late_threshold ? settings.late_threshold.substring(0, 5) : '10:15';
        const isLate = currentTimeStr > threshold;
        const finalStatus = isLate ? 'late' : 'present';

        // If late and no reason provided, require it
        if (isLate && !late_reason && req.user.role === 'employee') {
            return res.status(400).json({
                success: false,
                message: `You are late! Please provide a reason for being late.`,
                require_late_reason: true,
                is_late: true,
                threshold: threshold
            });
        }

        const [result] = await db.query(
            'INSERT INTO attendance (employee_id, date, status, check_in_time, late_reason, late_proof_image, late_proof_public_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [employee_id, date, finalStatus, currentTime, late_reason || null, lateProofImage, lateProofPublicId]
        );

        const [newRecord] = await db.query(
            'SELECT id, employee_id, date, status, check_in_time, late_reason, late_proof_image, created_at FROM attendance WHERE id = ?',
            [result.insertId]
        );

        const message = isLate 
            ? `Late check-in recorded at ${currentTimeStr}. Reason noted.`
            : `Attendance marked successfully at ${currentTimeStr}`;

        res.status(201).json({
            success: true,
            message,
            data: { ...newRecord[0], is_late: isLate }
        });
    } catch (error) {
        console.error('Mark attendance error:', error);
        res.status(500).json({ success: false, message: 'Error marking attendance' });
    }
};
const getAttendanceLogs = async (req, res) => {
    try {
        const { employee_id, start_date, end_date, limit } = req.query;
        let query = `
            SELECT a.*, e.full_name, e.employee_type
            FROM attendance a
            JOIN employees e ON a.employee_id = e.id
            WHERE 1=1
        `;
        const params = [];

        if (req.user.role === 'employee') {
            const [employees] = await db.query(
                'SELECT id FROM employees WHERE user_id = ?',
                [req.user.id]
            );
            if (employees.length > 0) {
                query += ' AND a.employee_id = ?';
                params.push(employees[0].id);
            }
        } else {
            if (employee_id) {
                query += ' AND a.employee_id = ?';
                params.push(employee_id);
            }
        }

        if (start_date) { query += ' AND a.date >= ?'; params.push(start_date); }
        if (end_date)   { query += ' AND a.date <= ?'; params.push(end_date); }

        query += ' ORDER BY a.date DESC, a.check_in_time DESC';

        if (limit) {
            query += ' LIMIT ?';
            params.push(parseInt(limit));
        }

        const [attendance] = await db.query(query, params);

        const formattedAttendance = attendance.map(record => ({
            ...record,
            check_in_time_display: record.check_in_time ?
                record.check_in_time.substring(0, 5) : null
        }));

        res.json({ success: true, data: formattedAttendance });
    } catch (error) {
        console.error('Get attendance logs error:', error);
        res.status(500).json({ success: false, message: 'Error fetching attendance logs' });
    }
};

const getTodayAttendanceStatus = async (req, res) => {
    try {
        const { employee_id } = req.params;
        const today = getTodayDatePakistan();

        const workingDay = await isWorkingDay(employee_id);
        const workingDays = await getEffectiveWorkingDays(employee_id);

        const [attendance] = await db.query(
            `SELECT id, employee_id, date, status, check_in_time, check_out_time, created_at
             FROM attendance
             WHERE employee_id = ? AND date = ?`,
            [employee_id, today]
        );

        const response = {
            marked: attendance.length > 0,
            is_working_day: workingDay,
            working_days: workingDays
        };

        if (attendance.length === 0) {
            return res.json({
                success: true,
                data: {
                    ...response,
                    message: workingDay
                        ? 'Attendance not marked for today'
                        : 'Today is not a working day for you'
                }
            });
        }

        res.json({
            success: true,
            data: {
                ...response,
                ...attendance[0],
                check_in_time_display: attendance[0].check_in_time ?
                    attendance[0].check_in_time.substring(0, 5) : null,
                message: `Marked present at ${attendance[0].check_in_time?.substring(0, 5) || 'earlier'}`
            }
        });
    } catch (error) {
        console.error('Get today attendance status error:', error);
        res.status(500).json({
            success: false,
            message: "Error checking today's attendance status"
        });
    }
};

// Delete old late proof images (older than 1 day)
const cleanupLateProofImages = async () => {
    try {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const cutoffDate = yesterday.toISOString().split('T')[0];
        
        // Find old images
        const [oldRecords] = await db.query(
            'SELECT id, late_proof_public_id FROM attendance WHERE late_proof_public_id IS NOT NULL AND date < ?',
            [cutoffDate]
        );
        
        const cloudinary = require('../../config/cloudinary');
        
        for (const record of oldRecords) {
            try {
                // Delete from Cloudinary
                await cloudinary.uploader.destroy(record.late_proof_public_id);
                
                // Clear from database
                await db.query(
                    'UPDATE attendance SET late_proof_image = NULL, late_proof_public_id = NULL WHERE id = ?',
                    [record.id]
                );
                
                console.log(`Deleted late proof image for attendance #${record.id}`);
            } catch (err) {
                console.error(`Error deleting image for #${record.id}:`, err);
            }
        }
        
        console.log(`Cleaned up ${oldRecords.length} old late proof images`);
    } catch (error) {
        console.error('Cleanup late proof images error:', error);
    }
};

const getAttendanceStats = async (req, res) => {
    try {
        const { employee_id, month, year } = req.query;
        const targetDate = month && year ? `${year}-${month.padStart(2, '0')}` : null;

        let query = `
            SELECT
                e.id as employee_id,
                e.full_name,
                COUNT(CASE WHEN a.status = 'present' THEN 1 END) as present_days,
                COUNT(CASE WHEN a.status = 'absent' THEN 1 END) as absent_days,
                COUNT(CASE WHEN a.status = 'late' THEN 1 END) as late_days,
                COUNT(a.id) as total_days
            FROM employees e
            LEFT JOIN attendance a ON e.id = a.employee_id
            ${targetDate ? "AND DATE_FORMAT(a.date, '%Y-%m') = ?" : ''}
            ${employee_id ? 'WHERE e.id = ?' : ''}
            GROUP BY e.id, e.full_name
            ORDER BY e.full_name
        `;

        const params = [];
        if (targetDate) params.push(targetDate);
        if (employee_id) params.push(employee_id);

        const [stats] = await db.query(query, params);
        res.json({ success: true, data: stats });
    } catch (error) {
        console.error('Get attendance stats error:', error);
        res.status(500).json({ success: false, message: 'Error fetching attendance statistics' });
    }
};
// Get late proof image details
const getLateProofImage = async (req, res) => {
    try {
        const { id } = req.params;
        
        const [attendance] = await db.query(
            'SELECT id, late_proof_image, late_proof_public_id FROM attendance WHERE id = ?',
            [id]
        );
        
        if (attendance.length === 0) {
            return res.status(404).json({ success: false, message: 'Attendance record not found' });
        }
        
        res.json({ success: true, data: attendance[0] });
    } catch (error) {
        console.error('Get late proof error:', error);
        res.status(500).json({ success: false, message: 'Error fetching proof' });
    }
};

const getTodayAttendance = async (req, res) => {
    try {
        const today = getTodayDatePakistan();

        const [attendance] = await db.query(`
            SELECT a.*, e.full_name, e.employee_type,
                   TIME_FORMAT(a.check_in_time, '%H:%i') as check_in_time_formatted,
                   TIME_FORMAT(a.check_out_time, '%H:%i') as check_out_time_formatted
            FROM attendance a
            JOIN employees e ON a.employee_id = e.id
            WHERE a.date = ?
            ORDER BY a.check_in_time DESC, e.full_name
        `, [today]);

        const [missingAttendance] = await db.query(`
            SELECT e.id, e.full_name, e.employee_type
            FROM employees e
            WHERE e.status = 'active'
            AND e.id NOT IN (
                SELECT employee_id FROM attendance WHERE date = ?
            )
        `, [today]);

        res.json({
            success: true,
            data: { marked: attendance, pending: missingAttendance }
        });
    } catch (error) {
        console.error('Get today attendance error:', error);
        res.status(500).json({ success: false, message: "Error fetching today's attendance" });
    }
};

// Mark checkout
const markCheckout = async (req, res) => {
    try {
        const { employee_id, date } = req.body;

        if (!employee_id || !date) {
            return res.status(400).json({ success: false, message: 'employee_id and date are required' });
        }

        if (req.user.role === 'employee') {
            const [employees] = await db.query(
                'SELECT id FROM employees WHERE user_id = ?',
                [req.user.id]
            );

            if (employees.length === 0 || employees[0].id !== parseInt(employee_id)) {
                return res.status(403).json({ success: false, message: 'You can only mark your own checkout' });
            }
        }

        const [existing] = await db.query(
            'SELECT id, check_in_time, check_out_time FROM attendance WHERE employee_id = ? AND date = ?',
            [employee_id, date]
        );
        // Check if employee is on approved leave for today
        const [approvedLeaves] = await db.query(
            `SELECT id, leave_type FROM leave_requests 
             WHERE employee_id = ? 
               AND status = 'approved' 
               AND ? BETWEEN start_date AND end_date`,
            [employee_id, date]
        );

        if (approvedLeaves.length > 0) {
            return res.status(400).json({
                success: false,
                message: `You are on approved ${approvedLeaves[0].leave_type} leave today. Cannot checkout.`,
                on_leave: true
            });
        }

        if (existing.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No attendance record found for today. Please mark attendance first.'
            });
        }

        if (existing[0].check_out_time) {
            return res.status(400).json({
                success: false,
                message: `Checkout already marked at ${existing[0].check_out_time.substring(0, 5)}`
            });
        }

        const currentTime = getCurrentTimePakistan();

        await db.query(
            'UPDATE attendance SET check_out_time = ? WHERE id = ?',
            [currentTime, existing[0].id]
            
        );
                    autoCalculateHours(employee_id, date);



        res.json({
            success: true,
            message: `Checkout marked successfully at ${currentTime.substring(0, 5)}`,
            data: {
                check_in_time: existing[0].check_in_time,
                check_out_time: currentTime
            }
        });
    } catch (error) {
        console.error('Mark checkout error:', error);
        res.status(500).json({ success: false, message: 'Error marking checkout' });
    }
};

// Get working days for an employee
const getEmployeeWorkingDays = async (req, res) => {
    try {
        const { employee_id } = req.params;

        const workingDays = await getEffectiveWorkingDays(employee_id);

        if (!workingDays) {
            return res.status(404).json({ success: false, message: 'Employee not found' });
        }

        const [employee] = await db.query(
            'SELECT id, full_name, employee_type, working_days FROM employees WHERE id = ?',
            [employee_id]
        );

        res.json({
            success: true,
            data: {
                employee_id: parseInt(employee_id),
                working_days: workingDays,
                employee_type: employee[0].employee_type,
                full_name: employee[0].full_name
            }
        });
    } catch (error) {
        console.error('Get employee working days error:', error);
        res.status(500).json({ success: false, message: 'Error fetching working days' });
    }
};

// Check if today is a working day
const checkWorkingDay = async (req, res) => {
    try {
        const { employee_id } = req.params;

        const workingDay = await isWorkingDay(employee_id);
        const workingDays = await getEffectiveWorkingDays(employee_id);

        const todayDay = getDayNamePakistan();

        res.json({
            success: true,
            data: {
                is_working_day: workingDay,
                today: todayDay,
                working_days: workingDays,
                message: workingDay
                    ? `${todayDay} is a working day for you`
                    : `${todayDay} is not a working day. Your working days: ${workingDays.join(', ')}`
            }
        });
    } catch (error) {
        console.error('Check working day error:', error);
        res.status(500).json({ success: false, message: 'Error checking working day' });
    }

};
// Calculate daily hours from check-in/check-out
const calculateDailyHours = async (req, res) => {
    try {
        const { employee_id, work_date } = req.body;
        
        const [attendance] = await db.query(
            `SELECT check_in_time, check_out_time, status 
             FROM attendance 
             WHERE employee_id = ? AND date = ? AND status = 'present'`,
            [employee_id, work_date]
        );
        
        if (attendance.length === 0) {
            return res.json({ 
                success: true, 
                data: { hours_worked: 0, is_present: false } 
            });
        }
        
        const { check_in_time, check_out_time } = attendance[0];
        
        if (!check_in_time || !check_out_time) {
            return res.json({ 
                success: true, 
                data: { hours_worked: 0, is_present: true } 
            });
        }
        
        const [inHours, inMinutes] = check_in_time.split(':').map(Number);
        const [outHours, outMinutes] = check_out_time.split(':').map(Number);
        
        const totalMinutes = (outHours * 60 + outMinutes) - (inHours * 60 + inMinutes);
        const hoursWorked = Math.max(0, parseFloat((totalMinutes / 60).toFixed(2)));
        
        await db.query(
            `INSERT INTO daily_work_hours (employee_id, work_date, check_in_time, check_out_time, hours_worked, is_present)
             VALUES (?, ?, ?, ?, ?, 1)
             ON DUPLICATE KEY UPDATE 
               check_in_time = VALUES(check_in_time),
               check_out_time = VALUES(check_out_time),
               hours_worked = VALUES(hours_worked),
               is_present = 1`,
            [employee_id, work_date, check_in_time, check_out_time, hoursWorked]
        );
        
        res.json({ success: true, data: { hours_worked: hoursWorked, is_present: true } });
    } catch (error) {
        console.error('Calculate hours error:', error);
        res.status(500).json({ success: false, message: 'Error calculating hours' });
    }
};

// Get daily hours for an employee
const getDailyHours = async (req, res) => {
    try {
        const { employee_id, month, year } = req.query;
        
        let query = `SELECT * FROM daily_work_hours WHERE employee_id = ?`;
        const params = [employee_id];
        
        if (month && year) {
            query += ` AND MONTH(work_date) = ? AND YEAR(work_date) = ?`;
            params.push(month, year);
        }
        
        query += ` ORDER BY work_date DESC`;
        
        const [rows] = await db.query(query, params);
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error('Get daily hours error:', error);
        res.status(500).json({ success: false, message: 'Error fetching daily hours' });
    }
};

// Get monthly hours summary for all employees
const getMonthlyHoursSummary = async (req, res) => {
    try {
        const { month, year } = req.query;
        const targetMonth = month || (new Date().getMonth() + 1);
        const targetYear = year || new Date().getFullYear();
        
        const [rows] = await db.query(`
            SELECT 
                e.id,
                e.full_name,
                e.employee_type,
                e.gender,
                e.monthly_hours_target,
                COALESCE(SUM(dwh.hours_worked), 0) as total_hours_worked,
                COUNT(DISTINCT CASE WHEN dwh.is_present = 1 THEN dwh.work_date END) as days_present
            FROM employees e
            LEFT JOIN daily_work_hours dwh ON e.id = dwh.employee_id 
                AND MONTH(dwh.work_date) = ? 
                AND YEAR(dwh.work_date) = ?
            WHERE e.status = 'active'
            GROUP BY e.id
            ORDER BY total_hours_worked DESC
        `, [targetMonth, targetYear]);
        
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error('Get monthly summary error:', error);
        res.status(500).json({ success: false, message: 'Error fetching monthly summary' });
    }
};

// Update monthly hours target
const updateMonthlyHoursTarget = async (req, res) => {
    try {
        const { employee_id, monthly_hours_target } = req.body;
        
        await db.query(
            'UPDATE employees SET monthly_hours_target = ? WHERE id = ?',
            [monthly_hours_target, employee_id]
        );
        
        res.json({ success: true, message: 'Monthly hours target updated' });
    } catch (error) {
        console.error('Update hours target error:', error);
        res.status(500).json({ success: false, message: 'Error updating hours target' });
    }
};

// Auto-calculate hours after checkout
const autoCalculateHours = async (employeeId, workDate) => {
    try {
        const [attendance] = await db.query(
            `SELECT check_in_time, check_out_time FROM attendance 
             WHERE employee_id = ? AND date = ? AND status = 'present'`,
            [employeeId, workDate]
        );
        
        if (attendance.length > 0 && attendance[0].check_in_time && attendance[0].check_out_time) {
            const { check_in_time, check_out_time } = attendance[0];
            const [inH, inM] = check_in_time.split(':').map(Number);
            const [outH, outM] = check_out_time.split(':').map(Number);
            const totalMinutes = (outH * 60 + outM) - (inH * 60 + inM);
            const hoursWorked = Math.max(0, parseFloat((totalMinutes / 60).toFixed(2)));
            
            await db.query(
                `INSERT INTO daily_work_hours (employee_id, work_date, check_in_time, check_out_time, hours_worked, is_present)
                 VALUES (?, ?, ?, ?, ?, 1)
                 ON DUPLICATE KEY UPDATE 
                   check_in_time = VALUES(check_in_time),
                   check_out_time = VALUES(check_out_time),
                   hours_worked = VALUES(hours_worked),
                   is_present = 1`,
                [employeeId, workDate, check_in_time, check_out_time, hoursWorked]
            );
        }
    } catch (error) {
        console.error('Auto-calculate hours error:', error);
    }
};
// Get my own monthly hours (for employee)
const getMyMonthlyHours = async (req, res) => {
    try {
        const userId = req.user.id;
        const { month, year } = req.query;
        const targetMonth = month || (new Date().getMonth() + 1);
        const targetYear = year || new Date().getFullYear();
        
        // Get employee_id from users table
        const [employees] = await db.query(
            'SELECT id FROM employees WHERE user_id = ?',
            [userId]
        );
        
        if (employees.length === 0) {
            return res.status(404).json({ success: false, message: 'Employee not found' });
        }
        
        const employeeId = employees[0].id;
        
        // Get monthly hours summary
        const [summary] = await db.query(`
            SELECT 
                e.id,
                e.full_name,
                e.employee_type,
                e.monthly_hours_target,
                COALESCE(SUM(dwh.hours_worked), 0) as total_hours_worked,
                COUNT(DISTINCT CASE WHEN dwh.is_present = 1 THEN dwh.work_date END) as days_present
            FROM employees e
            LEFT JOIN daily_work_hours dwh ON e.id = dwh.employee_id 
                AND MONTH(dwh.work_date) = ? 
                AND YEAR(dwh.work_date) = ?
            WHERE e.id = ?
            GROUP BY e.id
        `, [targetMonth, targetYear, employeeId]);
        
        // Get daily breakdown
        const [dailyHours] = await db.query(
            `SELECT * FROM daily_work_hours 
             WHERE employee_id = ? 
             AND MONTH(work_date) = ? 
             AND YEAR(work_date) = ?
             ORDER BY work_date DESC`,
            [employeeId, targetMonth, targetYear]
        );
        
        res.json({ 
            success: true, 
            data: {
                summary: summary.length > 0 ? summary[0] : null,
                daily: dailyHours
            }
        });
    } catch (error) {
        console.error('Get my monthly hours error:', error);
        res.status(500).json({ success: false, message: 'Error fetching hours' });
    }
};

// Helper to get company settings
const getCompanySettingsHelper = async () => {
    try {
        const [settings] = await db.query('SELECT * FROM company_settings ORDER BY id DESC LIMIT 1');
        if (settings.length === 0) {
            return { late_threshold: '10:15:00', auto_checkout_time: '20:00:00', office_end_time: null };
        }
        return settings[0];
    } catch {
        return { late_threshold: '10:15:00', auto_checkout_time: '20:00:00', office_end_time: null };
    }
};

// Auto checkout all employees who haven't checked out
const autoCheckout = async () => {
    try {
        const today = getTodayDatePakistan();
        const settings = await getCompanySettingsHelper();
        const autoCheckoutTime = settings.auto_checkout_time || '20:00:00';
        
        console.log(`[AUTO-CHECKOUT] Starting for ${today} at ${autoCheckoutTime}`);
        
        // Find employees who checked in but haven't checked out
        const [pendingCheckouts] = await db.query(
            `SELECT id, employee_id, check_in_time 
             FROM attendance 
             WHERE date = ? 
               AND check_in_time IS NOT NULL 
               AND check_out_time IS NULL`,
            [today]
        );
        
        console.log(`[AUTO-CHECKOUT] Found ${pendingCheckouts.length} employees needing checkout`);
        
        if (pendingCheckouts.length > 0) {
            // Update check_out_time for all pending
            const [updateResult] = await db.query(
                `UPDATE attendance 
                 SET check_out_time = ? 
                 WHERE date = ? 
                   AND check_out_time IS NULL 
                   AND check_in_time IS NOT NULL`,
                [autoCheckoutTime, today]
            );
            
            console.log(`[AUTO-CHECKOUT] Updated ${updateResult.affectedRows} rows with checkout time ${autoCheckoutTime}`);
            
            // Calculate hours for each
            for (const record of pendingCheckouts) {
                try {
                    await autoCalculateHours(record.employee_id, today);
                    console.log(`[AUTO-CHECKOUT] Calculated hours for employee #${record.employee_id}`);
                } catch (calcErr) {
                    console.error(`[AUTO-CHECKOUT] Error calculating hours for #${record.employee_id}:`, calcErr.message);
                }
            }
        } else {
            console.log(`[AUTO-CHECKOUT] No pending checkouts found for ${today}`);
        }
    } catch (error) {
        console.error('[AUTO-CHECKOUT] Error:', error);
    }
};

// Get late attendance stats for an employee
const getLateStats = async (req, res) => {
    try {
        const { employee_id, month, year } = req.query;
        const targetMonth = month || (new Date().getMonth() + 1);
        const targetYear = year || new Date().getFullYear();
        
        const [stats] = await db.query(`
            SELECT 
                COUNT(CASE WHEN status = 'late' THEN 1 END) as late_days,
                COUNT(CASE WHEN status = 'present' THEN 1 END) as on_time_days,
                COUNT(CASE WHEN status IN ('present', 'late') THEN 1 END) as total_present
            FROM attendance 
            WHERE employee_id = ? 
              AND MONTH(date) = ? AND YEAR(date) = ?
              AND status IN ('present', 'late')
        `, [employee_id, targetMonth, targetYear]);
        
        // Get late details for tooltip
        const [lateDetails] = await db.query(`
            SELECT date, TIME_FORMAT(check_in_time, '%H:%i') as check_in, late_reason
            FROM attendance 
            WHERE employee_id = ? AND MONTH(date) = ? AND YEAR(date) = ? AND status = 'late'
            ORDER BY date DESC
        `, [employee_id, targetMonth, targetYear]);
        
        res.json({ 
            success: true, 
            data: { 
                ...stats[0], 
                late_days: stats[0]?.late_days || 0,
                on_time_days: stats[0]?.on_time_days || 0,
                total_present: stats[0]?.total_present || 0,
                late_details: lateDetails 
            } 
        });
    } catch (error) {
        console.error('Get late stats error:', error);
        res.status(500).json({ success: false, message: 'Error fetching late stats' });
    }
};

module.exports = {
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
    autoCalculateHours,
    getMyMonthlyHours,
    autoCheckout,
    getLateStats,
    getLateProofImage,
    cleanupLateProofImages
};