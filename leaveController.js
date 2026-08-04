const db = require('../../config/database');
const { sendEmail } = require('../../config/email');
const { leaveAppliedEmployee, leaveStatusUpdateEmployee, leaveAppliedAdmin } = require('../utils/emailTemplates');

// ─── APPLY LEAVE ──────────────────────────────────────────────────────────────
const applyLeave = async (req, res) => {
    try {
        const { employee_id, start_date, end_date, reason, leave_type, is_half_day, leave_time } = req.body;

        // Validate required fields
        if (!employee_id || !start_date || !reason || !leave_type) {
            return res.status(400).json({
                success: false,
                message: 'employee_id, start_date, reason and leave_type are required'
            });
        }

        const validTypes = ['casual', 'sick', 'earned', 'maternity'];
        if (!validTypes.includes(leave_type)) {
            return res.status(400).json({ success: false, message: 'Invalid leave_type' });
        }

        // For half day, end_date is same as start_date, leave_time is required
        const halfDay = is_half_day === true || is_half_day === 1 || is_half_day === '1';
        let start, end, daysCount;

        if (halfDay) {
            start = new Date(start_date);
            end = new Date(start_date);
            daysCount = 0.5;

            if (!leave_time) {
                return res.status(400).json({ success: false, message: 'Leave time is required for half day leave' });
            }
            
            // Half day can ONLY be casual leave
            if (leave_type !== 'casual') {
                return res.status(400).json({ 
                    success: false, 
                    message: 'Half day leave can only be applied from Casual Leave balance.' 
                });
            }
        } else {
            if (!end_date) {
                return res.status(400).json({ success: false, message: 'end_date is required for full day leave' });
            }
            start = new Date(start_date);
            end = new Date(end_date);
            daysCount = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
        }

        if (isNaN(start.getTime()) || isNaN(end.getTime())) {
            return res.status(400).json({ success: false, message: 'Invalid date format' });
        }
        if (end < start) {
            return res.status(400).json({ success: false, message: 'End date cannot be before start date' });
        }

        // Employees can only apply for themselves
        if (req.user.role === 'employee') {
            const [employees] = await db.query('SELECT id FROM employees WHERE user_id = ?', [req.user.id]);
            if (employees.length === 0 || employees[0].id !== parseInt(employee_id)) {
                return res.status(403).json({ success: false, message: 'You can only apply leave for yourself' });
            }
        }

        // Maternity is only for female employees
        if (leave_type === 'maternity') {
            const [empRows] = await db.query('SELECT gender FROM employees WHERE id = ?', [employee_id]);
            if (empRows.length === 0) {
                return res.status(404).json({ success: false, message: 'Employee not found' });
            }
            if (empRows[0].gender !== 'female') {
                return res.status(400).json({ success: false, message: 'Maternity leave is only applicable to female employees' });
            }
        }

        // Earned leave checks (enabled + eligibility)
        if (leave_type === 'earned') {
            const [empRows] = await db.query(
                'SELECT earned_leave_enabled, joining_date, full_name FROM employees WHERE id = ?', 
                [employee_id]
            );
            
            if (empRows.length === 0) {
                return res.status(404).json({ success: false, message: 'Employee not found' });
            }
            
            if (!empRows[0].earned_leave_enabled) {
                return res.status(400).json({ 
                    success: false, 
                    message: 'Earned leave is not enabled for this employee. Please contact your administrator.' 
                });
            }

            if (!empRows[0].joining_date) {
                return res.status(400).json({ 
                    success: false, 
                    message: 'Cannot determine earned leave eligibility. Joining date is not set for this employee.' 
                });
            }
            
            const joiningDate = new Date(empRows[0].joining_date);
            const oneYearAfterJoining = new Date(joiningDate);
            oneYearAfterJoining.setFullYear(oneYearAfterJoining.getFullYear() + 1);
            
            if (new Date() < oneYearAfterJoining) {
                return res.status(400).json({
                    success: false,
                    message: `Earned leave is only available after completing one year of service. ${empRows[0].full_name} will be eligible from ${oneYearAfterJoining.toLocaleDateString('en-PK', { year: 'numeric', month: 'long', day: 'numeric' })}`
                });
            }
        }

        const currentYear = new Date().getFullYear();

        // Fetch the full leave balance for this year
        const [balanceRows] = await db.query(
            `SELECT
                casual_total,  casual_used,
                sick_total,    sick_used,
                earned_total,  earned_used, earned_carried,
                maternity_total, maternity_used
             FROM leaves
             WHERE employee_id = ? AND year = ?`,
            [employee_id, currentYear]
        );

        if (balanceRows.length === 0) {
            return res.status(400).json({ success: false, message: 'Leave balance record not found for this employee' });
        }

        const balance = balanceRows[0];

        // Compute available per type
        const available = {
            casual:    balance.casual_total    - balance.casual_used,
            sick:      balance.sick_total      - balance.sick_used,
            earned:    (balance.earned_total + balance.earned_carried) - balance.earned_used,
            maternity: balance.maternity_total - balance.maternity_used
        };

        // Check if salary cut will apply (balance insufficient)
        const isSalaryCut = available[leave_type] < daysCount;

        // Overlap check
        const [overlapping] = await db.query(
            `SELECT id FROM leave_requests
             WHERE employee_id = ? AND status IN ('pending', 'approved')
               AND (
                   (start_date BETWEEN ? AND ?)
                   OR (end_date BETWEEN ? AND ?)
                   OR (start_date <= ? AND end_date >= ?)
               )`,
            [employee_id, start_date, halfDay ? start_date : end_date, start_date, halfDay ? start_date : end_date, start_date, halfDay ? start_date : end_date]
        );

        if (overlapping.length > 0) {
            return res.status(400).json({ success: false, message: 'You already have a leave request for overlapping dates' });
        }

        const finalEndDate = halfDay ? start_date : end_date;

        const [result] = await db.query(
            `INSERT INTO leave_requests
                (employee_id, start_date, end_date, days_count, reason, leave_type, is_half_day, leave_time, is_salary_cut, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
            [employee_id, start_date, finalEndDate, daysCount, reason, leave_type, halfDay ? 1 : 0, halfDay ? leave_time : null, isSalaryCut ? 1 : 0]
        );

        // ─── SEND EMAIL NOTIFICATIONS ─────────────────────────────────────────
        try {
            const [empData] = await db.query(
                'SELECT e.full_name, u.email FROM employees e JOIN users u ON e.user_id = u.id WHERE e.id = ?',
                [employee_id]
            );

            if (empData.length > 0) {
                const empEmail = empData[0].email;
                const empName = empData[0].full_name;
                const leaveTypeLabel = leave_type.charAt(0).toUpperCase() + leave_type.slice(1);
                const dateRange = halfDay 
                    ? new Date(start_date).toLocaleDateString('en-PK', { year: 'numeric', month: 'long', day: 'numeric' })
                    : `${new Date(start_date).toLocaleDateString('en-PK', { year: 'numeric', month: 'long', day: 'numeric' })} to ${new Date(finalEndDate).toLocaleDateString('en-PK', { year: 'numeric', month: 'long', day: 'numeric' })}`;

                // Email to employee
                sendEmail({
                    to: empEmail,
                    subject: `Leave Request Submitted - ${leaveTypeLabel} (${daysCount} day(s))`,
                    html: leaveAppliedEmployee({
                        employeeName: empName,
                        leaveType: leaveTypeLabel,
                        dateRange,
                        daysCount,
                        reason,
                        isHalfDay: halfDay,
                        isSalaryCut
                    })
                }).catch(err => console.error('Employee email error:', err));

                // Email to all admins
             const [admins] = await db.query(
    'SELECT email FROM admins WHERE is_active = 1'
);
                
                for (const admin of admins) {
                    sendEmail({
                        to: admin.email,
                        subject: `New Leave Request: ${empName} - ${leaveTypeLabel} (${daysCount} day(s))${isSalaryCut ? ' ⚠️ SALARY CUT' : ''}`,
                        html: leaveAppliedAdmin({
                            employeeName: empName,
                            leaveType: leaveTypeLabel,
                            dateRange,
                            daysCount,
                            reason,
                            isHalfDay: halfDay,
                            isSalaryCut
                        })
                    }).catch(err => console.error('Admin email error:', err));
                }
            }
        } catch (emailError) {
            console.error('Email notification error:', emailError);
            // Don't fail the request if email fails
        }

        res.status(201).json({
            success: true,
            message: halfDay ? 'Half day leave request submitted successfully' : 'Leave request submitted successfully',
            data: { 
                id: result.insertId, 
                days_count: daysCount, 
                leave_type, 
                is_half_day: halfDay,
                is_salary_cut: isSalaryCut
            }
        });
    } catch (error) {
        console.error('Apply leave error:', error);
        res.status(500).json({ success: false, message: 'Error submitting leave request' });
    }
};

// ─── GET LEAVE REQUESTS ───────────────────────────────────────────────────────
const getLeaveRequests = async (req, res) => {
    try {
        const { employee_id, status } = req.query;

        let query = `
            SELECT lr.*, e.full_name, e.employee_type, e.gender, u.email
            FROM leave_requests lr
            JOIN employees e ON lr.employee_id = e.id
            JOIN users u ON e.user_id = u.id
            WHERE 1=1
        `;
        const params = [];

        if (req.user.role === 'employee') {
            const [employees] = await db.query('SELECT id FROM employees WHERE user_id = ?', [req.user.id]);
            if (employees.length > 0) {
                query += ' AND lr.employee_id = ?';
                params.push(employees[0].id);
            }
        } else {
            if (employee_id) { query += ' AND lr.employee_id = ?'; params.push(employee_id); }
        }

        if (status) { query += ' AND lr.status = ?'; params.push(status); }

        query += ' ORDER BY lr.created_at DESC';

        const [requests] = await db.query(query, params);
        res.json({ success: true, data: requests });
    } catch (error) {
        console.error('Get leave requests error:', error);
        res.status(500).json({ success: false, message: 'Error fetching leave requests' });
    }
};

// ─── APPROVE / REJECT LEAVE ───────────────────────────────────────────────────
const approveLeave = async (req, res) => {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        const { id } = req.params;
        const { status, rejection_reason } = req.body;
        const approverUserId = req.user.id;
        const approverRole = req.user.role;

        if (!['approved', 'rejected'].includes(status)) {
            await connection.rollback();
            return res.status(400).json({ success: false, message: 'Status must be approved or rejected' });
        }

       let validApproverId = null;

if (status === 'approved') {
    // super_admin, sub_admin, and admin roles are all in the admins table
    if (['super_admin', 'sub_admin', 'admin'].includes(approverRole)) {
        const [adminCheck] = await connection.query(
            'SELECT id FROM admins WHERE id = ? AND is_active = 1',
            [approverUserId]
        );
        
        if (adminCheck.length > 0) {
            validApproverId = approverUserId;
        } else {
            await connection.rollback();
            return res.status(400).json({ 
                success: false, 
                message: 'Approver not found or inactive in admins table' 
            });
        }
    } else {
        await connection.rollback();
        return res.status(400).json({ 
            success: false, 
            message: 'You do not have permission to approve leave requests' 
        });
    }
}

        const [requests] = await connection.query('SELECT * FROM leave_requests WHERE id = ?', [id]);
        if (requests.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: 'Leave request not found' });
        }

        const request = requests[0];
        if (request.status !== 'pending') {
            await connection.rollback();
            return res.status(400).json({ success: false, message: 'This leave request has already been processed' });
        }

        await connection.query(
            `UPDATE leave_requests
             SET status = ?, approved_by = ?, approval_date = NOW(), rejection_reason = ?
             WHERE id = ?`,
            [
                status,
                status === 'approved' ? validApproverId : null,
                status === 'rejected' ? (rejection_reason || null) : null,
                id
            ]
        );

        // Deduct leave balance on approval
        if (status === 'approved') {
            const currentYear = new Date().getFullYear();
            const leaveType = request.leave_type || 'casual';
            const daysToDeduct = parseFloat(request.days_count) || 0;
            const isSalaryCut = request.is_salary_cut === 1;

            const usedColumnMap = {
                casual:    'casual_used',
                sick:      'sick_used',
                earned:    'earned_used',
                maternity: 'maternity_used'
            };
            const usedCol = usedColumnMap[leaveType];

            if (usedCol) {
                if (isSalaryCut) {
                    // Salary cut: deduct only what's available, track full amount in used_leaves
                    const [currentBalance] = await connection.query(
                        `SELECT ${usedCol} as current_used, casual_total, sick_total, earned_total, maternity_total 
                         FROM leaves WHERE employee_id = ? AND year = ?`,
                        [request.employee_id, currentYear]
                    );
                    
                    if (currentBalance.length > 0) {
                        const totalColumnMap = {
                            casual: 'casual_total',
                            sick: 'sick_total',
                            earned: 'earned_total',
                            maternity: 'maternity_total'
                        };
                        const totalCol = totalColumnMap[leaveType];
                        const totalAllocated = currentBalance[0][totalCol] || 0;
                        const currentUsed = currentBalance[0].current_used || 0;
                        const remaining = totalAllocated - currentUsed;
                        const deductFromBalance = Math.max(0, Math.min(daysToDeduct, remaining));
                        
                        if (deductFromBalance > 0) {
                            await connection.query(
                                `UPDATE leaves
                                 SET ${usedCol} = ${usedCol} + ?,
                                     used_leaves = used_leaves + ?
                                 WHERE employee_id = ? AND year = ?`,
                                [deductFromBalance, daysToDeduct, request.employee_id, currentYear]
                            );
                        } else {
                            await connection.query(
                                `UPDATE leaves
                                 SET used_leaves = used_leaves + ?
                                 WHERE employee_id = ? AND year = ?`,
                                [daysToDeduct, request.employee_id, currentYear]
                            );
                        }
                    }
                } else {
                    await connection.query(
                        `UPDATE leaves
                         SET ${usedCol} = ${usedCol} + ?,
                             used_leaves = used_leaves + ?
                         WHERE employee_id = ? AND year = ?`,
                        [daysToDeduct, daysToDeduct, request.employee_id, currentYear]
                    );
                }
            }
        }

        await connection.commit();

        // ─── SEND EMAIL NOTIFICATION ─────────────────────────────────────────
        try {
            const [empData] = await connection.query(
                'SELECT e.full_name, u.email FROM employees e JOIN users u ON e.user_id = u.id WHERE e.id = ?',
                [request.employee_id]
            );

            if (empData.length > 0) {
                const leaveTypeLabel = (request.leave_type || 'casual').charAt(0).toUpperCase() + (request.leave_type || 'casual').slice(1);
                const dateRange = request.start_date === request.end_date 
                    ? new Date(request.start_date).toLocaleDateString('en-PK', { year: 'numeric', month: 'long', day: 'numeric' })
                    : `${new Date(request.start_date).toLocaleDateString('en-PK', { year: 'numeric', month: 'long', day: 'numeric' })} to ${new Date(request.end_date).toLocaleDateString('en-PK', { year: 'numeric', month: 'long', day: 'numeric' })}`;

                sendEmail({
                    to: empData[0].email,
                    subject: `Leave ${status === 'approved' ? 'Approved ✅' : 'Rejected ❌'} - ${leaveTypeLabel} (${request.days_count} day(s))`,
                    html: leaveStatusUpdateEmployee({
                        status,
                        leaveType: leaveTypeLabel,
                        dateRange,
                        daysCount: request.days_count,
                        rejectionReason: status === 'rejected' ? (rejection_reason || 'No reason provided') : null
                    })
                }).catch(err => console.error('Status update email error:', err));
            }
        } catch (emailError) {
            console.error('Email notification error:', emailError);
            // Don't fail the request if email fails
        }

        res.json({ success: true, message: `Leave request ${status} successfully` });
    } catch (error) {
        await connection.rollback();
        console.error('Approve leave error:', error);
        res.status(500).json({ success: false, message: 'Error processing leave request' });
    } finally {
        connection.release();
    }
};

// ─── GET LEAVE BALANCE ────────────────────────────────────────────────────────
const getLeaveBalance = async (req, res) => {
    try {
        let employeeId = req.params.employee_id || req.query.employee_id;
        const year = req.query.year;

        if (!employeeId && req.user.role === 'employee') {
            const [employees] = await db.query('SELECT id FROM employees WHERE user_id = ?', [req.user.id]);
            if (employees.length > 0) employeeId = employees[0].id;
        }

        if (!employeeId) {
            return res.status(400).json({ success: false, message: 'employee_id is required' });
        }

        // If year is not specified, default to current year for single query, or get all years
        let query = `
            SELECT
                year,
                casual_total,  casual_used,  (casual_total - casual_used)                    AS casual_remaining,
                sick_total,    sick_used,    (sick_total - sick_used)                          AS sick_remaining,
                earned_total,  earned_used,  earned_carried,
                (earned_total + earned_carried - earned_used)                                   AS earned_remaining,
                maternity_total, maternity_used, (maternity_total - maternity_used)            AS maternity_remaining,
                total_leaves,  used_leaves,  (total_leaves - used_leaves)                      AS remaining_leaves
             FROM leaves
             WHERE employee_id = ?`;
        
        const params = [employeeId];
        
        if (year) {
            query += ` AND year = ?`;
            params.push(year);
        }
        
        query += ` ORDER BY year DESC`;

        const [balance] = await db.query(query, params);

        // Add earned leave eligibility information
        const [empData] = await db.query(
            'SELECT joining_date, earned_leave_enabled FROM employees WHERE id = ?', 
            [employeeId]
        );
        
        if (empData.length > 0 && empData[0].joining_date) {
            const joiningDate = new Date(empData[0].joining_date);
            const oneYearAfterJoining = new Date(joiningDate);
            oneYearAfterJoining.setFullYear(oneYearAfterJoining.getFullYear() + 1);
            
            const earnedLeaveEnabled = empData[0].earned_leave_enabled !== 0;
            const earnedLeaveEligible = earnedLeaveEnabled && (new Date() >= oneYearAfterJoining);
            
            balance.forEach(b => {
                b.earned_leave_enabled = earnedLeaveEnabled;
                b.earned_leave_eligible = earnedLeaveEligible;
                b.earned_leave_eligible_from = oneYearAfterJoining.toISOString().split('T')[0];
                
                if (!earnedLeaveEligible) {
                    b.earned_remaining = 0;
                }
            });
        }

        res.json({ success: true, data: balance });
    } catch (error) {
        console.error('Get leave balance error:', error);
        res.status(500).json({ success: false, message: 'Error fetching leave balance' });
    }
};

// ─── UPDATE LEAVE BALANCE ─────────────────────────────────────────────────────
// Update leave balance (already exists - just ensure it handles all types)
const updateLeaveBalance = async (req, res) => {
    try {
        const { employee_id, casual_total, sick_total, earned_total, maternity_total } = req.body;
        const targetYear = new Date().getFullYear();

        if (!employee_id) {
            return res.status(400).json({ success: false, message: 'employee_id is required' });
        }

        const [emp] = await db.query('SELECT gender FROM employees WHERE id = ?', [employee_id]);
        if (emp.length === 0) return res.status(404).json({ success: false, message: 'Employee not found' });

        const isFemale = emp[0].gender === 'female';
        const maternityTotal = isFemale ? (parseInt(maternity_total) || 0) : 0;
        const casual = parseInt(casual_total) || 0;
        const sick = parseInt(sick_total) || 0;
        const earned = parseInt(earned_total) || 0;
        const computedTotal = casual + sick + earned + maternityTotal;

        const [existing] = await db.query('SELECT id FROM leaves WHERE employee_id = ? AND year = ?', [employee_id, targetYear]);

        if (existing.length > 0) {
            await db.query(
                `UPDATE leaves SET casual_total=?, sick_total=?, earned_total=?, maternity_total=?, total_leaves=? 
                 WHERE employee_id=? AND year=?`,
                [casual, sick, earned, maternityTotal, computedTotal, employee_id, targetYear]
            );
        } else {
            await db.query(
                `INSERT INTO leaves (employee_id, year, casual_total, casual_used, sick_total, sick_used,
                 earned_total, earned_used, earned_carried, maternity_total, maternity_used, total_leaves, used_leaves)
                 VALUES (?, ?, ?, 0, ?, 0, ?, 0, 0, ?, 0, ?, 0)`,
                [employee_id, targetYear, casual, sick, earned, maternityTotal, computedTotal]
            );
        }

        res.json({ success: true, message: 'Leave balance updated' });
    } catch (error) {
        console.error('Update leave balance error:', error);
        res.status(500).json({ success: false, message: 'Error updating leave balance' });
    }
};

// Reset leave balance - zero everything
const resetLeaveBalance = async (req, res) => {
    try {
        const { employee_id } = req.body;
        const currentYear = new Date().getFullYear();

        if (!employee_id) {
            return res.status(400).json({ success: false, message: 'employee_id is required' });
        }

        // Get template defaults
        const [emp] = await db.query(
            `SELECT e.id, e.gender, lt.casual_leaves, lt.sick_leaves, lt.earned_leaves, lt.maternity_leaves
             FROM employees e LEFT JOIN leave_templates lt ON e.leave_template_id = lt.id WHERE e.id = ?`,
            [employee_id]
        );

        if (emp.length === 0) return res.status(404).json({ success: false, message: 'Employee not found' });

        const casual = emp[0].casual_leaves || 10;
        const sick = emp[0].sick_leaves || 8;
        const earned = emp[0].earned_leaves || 14;
        const maternity = emp[0].gender === 'female' ? (emp[0].maternity_leaves || 0) : 0;
        const total = casual + sick + earned + maternity;

        // Delete old and insert fresh
        await db.query('DELETE FROM leaves WHERE employee_id = ? AND year = ?', [employee_id, currentYear]);
        await db.query(
            `INSERT INTO leaves (employee_id, year, casual_total, casual_used, sick_total, sick_used,
             earned_total, earned_used, earned_carried, maternity_total, maternity_used, total_leaves, used_leaves)
             VALUES (?, ?, ?, 0, ?, 0, ?, 0, 0, ?, 0, ?, 0)`,
            [employee_id, currentYear, casual, sick, earned, maternity, total]
        );

        res.json({ success: true, message: 'Leave balance reset to template defaults' });
    } catch (error) {
        console.error('Reset leave balance error:', error);
        res.status(500).json({ success: false, message: 'Error resetting leave balance' });
    }
};



// Get single employee balance for editing
const getEmployeeBalanceDetail = async (req, res) => {
    try {
        const { employee_id } = req.query;
        const targetYear = new Date().getFullYear();

        if (!employee_id) {
            return res.status(400).json({ success: false, message: 'employee_id is required' });
        }

        const [balance] = await db.query(
            `SELECT casual_total, casual_used, sick_total, sick_used,
                    earned_total, earned_used, earned_carried,
                    maternity_total, maternity_used, total_leaves, used_leaves
             FROM leaves 
             WHERE employee_id = ? AND year = ?`,
            [employee_id, targetYear]
        );

        const [emp] = await db.query(
            'SELECT gender, leave_template_id, full_name FROM employees WHERE id = ?',
            [employee_id]
        );

        res.json({ 
            success: true, 
            data: {
                employee: emp[0] || null,
                balance: balance[0] || {
                    casual_total: 10, casual_used: 0,
                    sick_total: 8, sick_used: 0,
                    earned_total: 14, earned_used: 0, earned_carried: 0,
                    maternity_total: 0, maternity_used: 0,
                    total_leaves: 18, used_leaves: 0
                }
            }
        });
    } catch (error) {
        console.error('Get employee balance detail error:', error);
        res.status(500).json({ success: false, message: 'Error fetching balance' });
    }
};



// ─── YEAR-END CARRY FORWARD ───────────────────────────────────────────────────
const runYearEndCarryForward = async (req, res) => {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        const { year, custom_carry_forward } = req.body;
        const targetYear = year || new Date().getFullYear();
        const nextYear = targetYear + 1;

        const [employees] = await connection.query(`
            SELECT 
                e.id,
                e.full_name,
                e.employee_type,
                l.earned_total,
                l.earned_used,
                l.earned_carried,
                (l.earned_total + COALESCE(l.earned_carried, 0) - l.earned_used) AS earned_remaining,
                lt.earned_leave_max_carry
            FROM employees e
            JOIN leaves l ON e.id = l.employee_id AND l.year = ?
            LEFT JOIN leave_templates lt ON e.leave_template_id = lt.id
            WHERE e.status = 'active'
        `, [targetYear]);

        const results = [];
        const errors = [];

        for (const emp of employees) {
            try {
                let carryForward = 0;

                if (emp.employee_type === 'full_time') {
                    const unusedEarned = emp.earned_remaining || 0;
                    const maxCarry = emp.earned_leave_max_carry || 28;
                    carryForward = Math.max(0, Math.min(unusedEarned, maxCarry));
                } else {
                    if (custom_carry_forward && custom_carry_forward[emp.id] !== undefined) {
                        const customValue = parseInt(custom_carry_forward[emp.id]) || 0;
                        const unusedEarned = emp.earned_remaining || 0;
                        
                        if (customValue > unusedEarned) {
                            errors.push({
                                employee_id: emp.id,
                                full_name: emp.full_name,
                                message: `Cannot carry forward more than available earned leaves (${unusedEarned} available)`
                            });
                            continue;
                        }
                        carryForward = customValue;
                    } else {
                        carryForward = 0;
                    }
                }

                const [existingNextYear] = await connection.query(
                    'SELECT id, earned_carried FROM leaves WHERE employee_id = ? AND year = ?',
                    [emp.id, nextYear]
                );

                if (existingNextYear.length > 0) {
                    await connection.query(
                        'UPDATE leaves SET earned_carried = earned_carried + ? WHERE employee_id = ? AND year = ?',
                        [carryForward, emp.id, nextYear]
                    );
                } else {
                    const [template] = await connection.query(
                        `SELECT 
                            COALESCE(lt.casual_leaves, 10) AS casual_leaves,
                            COALESCE(lt.sick_leaves, 8) AS sick_leaves,
                            COALESCE(lt.earned_leaves, 14) AS earned_leaves,
                            COALESCE(lt.maternity_leaves, 0) AS maternity_leaves
                         FROM employees e
                         LEFT JOIN leave_templates lt ON e.leave_template_id = lt.id
                         WHERE e.id = ?`,
                        [emp.id]
                    );

                    const tpl = template.length > 0 ? template[0] : {
                        casual_leaves: 10,
                        sick_leaves: 8,
                        earned_leaves: 14,
                        maternity_leaves: 0
                    };

                    const [empData] = await connection.query(
                        'SELECT gender FROM employees WHERE id = ?',
                        [emp.id]
                    );
                    const isFemale = empData.length > 0 && empData[0].gender === 'female';
                    const maternityTotal = isFemale ? tpl.maternity_leaves : 0;
                    const totalLeaves = tpl.casual_leaves + tpl.sick_leaves + tpl.earned_leaves + maternityTotal;

                    await connection.query(
                        `INSERT INTO leaves 
                            (employee_id, year, 
                             casual_total, casual_used,
                             sick_total, sick_used,
                             earned_total, earned_used, earned_carried,
                             maternity_total, maternity_used,
                             total_leaves, used_leaves)
                         VALUES (?, ?, ?, 0, ?, 0, ?, 0, ?, ?, 0, ?, 0)`,
                        [
                            emp.id, nextYear,
                            tpl.casual_leaves,
                            tpl.sick_leaves,
                            tpl.earned_leaves,
                            carryForward,
                            maternityTotal,
                            totalLeaves
                        ]
                    );
                }

                results.push({
                    employee_id: emp.id,
                    full_name: emp.full_name,
                    employee_type: emp.employee_type,
                    carried_forward: carryForward
                });
            } catch (empError) {
                console.error(`Error processing employee ${emp.id}:`, empError);
                errors.push({
                    employee_id: emp.id,
                    full_name: emp.full_name,
                    message: empError.message
                });
            }
        }

        await connection.commit();

        res.json({
            success: true,
            message: `Year-end carry-forward completed for ${targetYear} → ${nextYear}. ${results.length} employees processed.`,
            data: {
                processed: results,
                errors: errors.length > 0 ? errors : undefined
            }
        });
    } catch (error) {
        await connection.rollback();
        console.error('Year-end carry-forward error:', error);
        res.status(500).json({ success: false, message: 'Error running year-end carry-forward' });
    } finally {
        connection.release();
    }
};

module.exports = {
    applyLeave,
    getLeaveRequests,
    approveLeave,
    getLeaveBalance,
    updateLeaveBalance,
    runYearEndCarryForward,
    getEmployeeBalanceDetail,
    resetLeaveBalance
};