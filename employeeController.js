const bcrypt = require('bcryptjs');
const db = require('../../config/database');

// ─── VALIDATION HELPERS ───────────────────────────────────────────────────────

const validateCNIC = (cnic) => {
    if (!cnic) return { valid: false, message: 'CNIC is required' };
    const cleanCNIC = cnic.replace(/[^0-9]/g, '');
    if (cleanCNIC.length > 13) return { valid: false, message: 'CNIC cannot exceed 13 digits' };
    if (cleanCNIC.length !== 13) return { valid: false, message: 'CNIC must be exactly 13 digits' };
    return { valid: true, cleanCNIC };
};

// ✅ FIX Issue 3: return empty string instead of null so DB NOT NULL column is satisfied
const validatePhone = (phone) => {
    if (!phone || phone.trim() === '') return { valid: true, cleanPhone: '' };
    const cleanPhone = phone.replace(/[^0-9+]/g, '');
    const digitsOnly = cleanPhone.replace(/\+/g, '');
    if (digitsOnly.length > 11) return { valid: false, message: 'Phone number cannot exceed 11 digits' };
    return { valid: true, cleanPhone };
};

// Accepted day names for working_days JSON
const VALID_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

// Default Mon–Fri for full_time (stored as null in DB, resolved at runtime)
const FULL_TIME_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

// ✅ FIX Issue 4: robust helper — handles JSON array, JSON string, comma-separated, and bare single-day strings
const parseWorkingDays = (workingDays) => {
    if (!workingDays) return FULL_TIME_DAYS;

    // Already a JS array (mysql2 may auto-parse JSON columns)
    if (Array.isArray(workingDays)) {
        return workingDays.map(d => d.trim().toLowerCase()).filter(d => d);
    }

    if (typeof workingDays === 'string') {
        const trimmed = workingDays.trim();

        // Try JSON parse first (handles '["monday","friday"]' and '"thursday,friday"')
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
            // Not valid JSON — fall through to plain string handling
        }

        // Plain comma-separated: "thursday,friday"
        if (trimmed.includes(',')) {
            return trimmed.split(',').map(d => d.trim().toLowerCase()).filter(d => d);
        }

        // Single bare day name: "thursday"
        const single = trimmed.toLowerCase();
        if (VALID_DAYS.includes(single)) return [single];
    }

    return FULL_TIME_DAYS;
};

const validateWorkingDays = (days) => {
    if (!Array.isArray(days) || days.length === 0) {
        return { valid: false, message: 'working_days must be a non-empty array of day names' };
    }
    for (const d of days) {
        if (!VALID_DAYS.includes(d.toLowerCase())) {
            return { valid: false, message: `Invalid day: "${d}". Must be one of: ${VALID_DAYS.join(', ')}` };
        }
    }
    return { valid: true, cleanDays: days.map(d => d.toLowerCase()) };
};

// Types that require explicit working_days selection
const FLEXIBLE_TYPES = ['part_time', 'working_student', 'intern'];

// ─── GET ALL EMPLOYEES ────────────────────────────────────────────────────────
const getAllEmployees = async (req, res) => {
    try {
        const [employees] = await db.query(`
            SELECT
                e.*,
                u.email,
                u.role,
                u.is_active,
                lt.name             AS leave_template_name,
                lt.casual_leaves    AS tpl_casual,
                lt.sick_leaves      AS tpl_sick,
                lt.earned_leaves    AS tpl_earned,
                lt.maternity_leaves AS tpl_maternity,
                COALESCE(l.total_leaves,  20) AS total_leaves,
                COALESCE(l.used_leaves,    0) AS used_leaves,
                (COALESCE(l.total_leaves, 20) - COALESCE(l.used_leaves, 0)) AS remaining_leaves,
                COALESCE(l.casual_total,  10) AS casual_total,
                COALESCE(l.casual_used,    0) AS casual_used,
                COALESCE(l.sick_total,     8) AS sick_total,
                COALESCE(l.sick_used,      0) AS sick_used,
                COALESCE(l.earned_total,  14) AS earned_total,
                COALESCE(l.earned_used,    0) AS earned_used,
                COALESCE(l.earned_carried, 0) AS earned_carried,
                COALESCE(l.maternity_total, 0) AS maternity_total,
                COALESCE(l.maternity_used,  0) AS maternity_used
            FROM employees e
            JOIN users u ON e.user_id = u.id
            LEFT JOIN leave_templates lt ON e.leave_template_id = lt.id
            LEFT JOIN leaves l ON e.id = l.employee_id AND l.year = YEAR(CURRENT_DATE)
            ORDER BY e.created_at DESC
        `);

        res.json({ success: true, data: employees });
    } catch (error) {
        console.error('Get all employees error:', error);
        res.status(500).json({ success: false, message: 'Error fetching employees' });
    }
};

// ─── GET EMPLOYEE BY ID ───────────────────────────────────────────────────────
const getEmployeeById = async (req, res) => {
    try {
        const { id } = req.params;

        const [employees] = await db.query(`
            SELECT
                e.*,
                u.email,
                u.role,
                u.is_active,
                lt.name             AS leave_template_name,
                lt.casual_leaves    AS tpl_casual,
                lt.sick_leaves      AS tpl_sick,
                lt.earned_leaves    AS tpl_earned,
                lt.maternity_leaves AS tpl_maternity,
                COALESCE(l.total_leaves,  20) AS total_leaves,
                COALESCE(l.used_leaves,    0) AS used_leaves,
                (COALESCE(l.total_leaves, 20) - COALESCE(l.used_leaves, 0)) AS remaining_leaves,
                COALESCE(l.casual_total,  10) AS casual_total,
                COALESCE(l.casual_used,    0) AS casual_used,
                COALESCE(l.sick_total,     8) AS sick_total,
                COALESCE(l.sick_used,      0) AS sick_used,
                COALESCE(l.earned_total,  14) AS earned_total,
                COALESCE(l.earned_used,    0) AS earned_used,
                COALESCE(l.earned_carried, 0) AS earned_carried,
                COALESCE(l.maternity_total, 0) AS maternity_total,
                COALESCE(l.maternity_used,  0) AS maternity_used
            FROM employees e
            JOIN users u ON e.user_id = u.id
            LEFT JOIN leave_templates lt ON e.leave_template_id = lt.id
            LEFT JOIN leaves l ON e.id = l.employee_id AND l.year = YEAR(CURRENT_DATE)
            WHERE e.id = ?
        `, [id]);

        if (employees.length === 0) {
            return res.status(404).json({ success: false, message: 'Employee not found' });
        }

        const employee = employees[0];
        employee.effective_working_days = parseWorkingDays(employee.working_days);

        res.json({ success: true, data: employee });
    } catch (error) {
        console.error('Get employee by ID error:', error);
        res.status(500).json({ success: false, message: 'Error fetching employee' });
    }
};

// ─── CREATE EMPLOYEE ──────────────────────────────────────────────────────────
const createEmployee = async (req, res) => {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

       const {
    full_name, email, password, cnic, phone, address,
    employee_type, joining_date, contract_start_date,
    contract_end_date, status,
    gender,
    leave_template_id,
    working_days,
    earned_leave_enabled,
    monthly_hours_target
} = req.body;

        // Required fields
        if (!full_name || !email || !password || !cnic) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: 'Full name, email, password, and CNIC are required'
            });
        }

        // CNIC
        const cnicValidation = validateCNIC(cnic);
        if (!cnicValidation.valid) {
            await connection.rollback();
            return res.status(400).json({ success: false, message: cnicValidation.message });
        }

        // ✅ Phone — now returns '' instead of null when empty
        const phoneValidation = validatePhone(phone);
        if (!phoneValidation.valid) {
            await connection.rollback();
            return res.status(400).json({ success: false, message: phoneValidation.message });
        }

        // Working days — required for flexible types, ignored for full_time
        const effectiveType = employee_type || 'full_time';
        let storedWorkingDays = null;   // null = Mon–Fri default

        if (FLEXIBLE_TYPES.includes(effectiveType)) {
            if (!working_days) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: `working_days is required for employee type "${effectiveType}"`
                });
            }
            const wdValidation = validateWorkingDays(working_days);
            if (!wdValidation.valid) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: wdValidation.message });
            }
            storedWorkingDays = JSON.stringify(wdValidation.cleanDays);
        }

        // Duplicate email check
        const [existingUsers] = await connection.query('SELECT id FROM users WHERE email = ?', [email]);
        if (existingUsers.length > 0) {
            await connection.rollback();
            return res.status(400).json({ success: false, message: 'Email already exists' });
        }

        // Duplicate CNIC check
        const [existingCNIC] = await connection.query(
            'SELECT id FROM employees WHERE cnic = ?',
            [cnicValidation.cleanCNIC]
        );
        if (existingCNIC.length > 0) {
            await connection.rollback();
            return res.status(400).json({ success: false, message: 'CNIC already exists' });
        }

        // Resolve leave template — fall back to system default
        let templateId = leave_template_id ? parseInt(leave_template_id) : null;
        if (!templateId) {
            const [defaults] = await connection.query(
                'SELECT id FROM leave_templates WHERE is_default = TRUE LIMIT 1'
            );
            if (defaults.length > 0) templateId = defaults[0].id;
        }

        // Fetch template values for seeding the leaves record
        let templateValues = { casual_leaves: 10, sick_leaves: 8, earned_leaves: 14, maternity_leaves: 0 };
        if (templateId) {
            const [tplRows] = await connection.query(
                'SELECT casual_leaves, sick_leaves, earned_leaves, maternity_leaves FROM leave_templates WHERE id = ?',
                [templateId]
            );
            if (tplRows.length > 0) templateValues = tplRows[0];
        }

        const effectiveGender = gender || 'male';
        const maternityTotal  = effectiveGender === 'female' ? templateValues.maternity_leaves : 0;
        const legacyTotal     = templateValues.casual_leaves + templateValues.sick_leaves +
                                templateValues.earned_leaves + maternityTotal;

        const hashedPassword = await bcrypt.hash(password, 10);

        const [userResult] = await connection.query(
            'INSERT INTO users (email, password, role) VALUES (?, ?, ?)',
            [email, hashedPassword, 'employee']
        );

const monthlyHoursTarget = req.body.monthly_hours_target || 160;

const [employeeResult] = await connection.query(
    `INSERT INTO employees
        (user_id, full_name, cnic, phone, address, employee_type,
         joining_date, contract_start_date, contract_end_date, status,
         gender, leave_template_id, working_days, earned_leave_enabled, monthly_hours_target)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
        userResult.insertId,
        full_name,
        cnicValidation.cleanCNIC,
        phoneValidation.cleanPhone,
        address || null,
        effectiveType,
        joining_date || null,
        contract_start_date || null,
        contract_end_date   || null,
        status || 'active',
        effectiveGender,
        templateId,
        storedWorkingDays,
        earned_leave_enabled !== undefined ? earned_leave_enabled : true,
        monthlyHoursTarget
    ]
);

        // Seed leave balance for current year
        await connection.query(
            `INSERT INTO leaves
                (employee_id, year,
                 casual_total, casual_used,
                 sick_total,   sick_used,
                 earned_total, earned_used, earned_carried,
                 maternity_total, maternity_used,
                 total_leaves, used_leaves)
             VALUES (?, ?, ?, 0, ?, 0, ?, 0, 0, ?, 0, ?, 0)`,
            [
                employeeResult.insertId,
                new Date().getFullYear(),
                templateValues.casual_leaves,
                templateValues.sick_leaves,
                templateValues.earned_leaves,
                maternityTotal,
                legacyTotal
            ]
        );

        await connection.commit();

        res.status(201).json({
            success: true,
            message: 'Employee created successfully',
            data: { id: employeeResult.insertId }
        });
    } catch (error) {
        await connection.rollback();
        console.error('Create employee error:', error);
        res.status(500).json({ success: false, message: 'Error creating employee' });
    } finally {
        connection.release();
    }
};

// ─── UPDATE EMPLOYEE ──────────────────────────────────────────────────────────
const updateEmployee = async (req, res) => {
    try {
        const { id } = req.params;
        const {
    full_name, cnic, phone, address, employee_type,
    joining_date, contract_start_date, contract_end_date, status,
    gender, leave_template_id, working_days,
    earned_leave_enabled
} = req.body;

        // CNIC
        let cleanCNIC = null;
        if (cnic) {
            const cnicValidation = validateCNIC(cnic);
            if (!cnicValidation.valid) {
                return res.status(400).json({ success: false, message: cnicValidation.message });
            }
            cleanCNIC = cnicValidation.cleanCNIC;
        }

        // ✅ Phone — '' instead of null
        let cleanPhone = '';
        if (phone !== undefined) {
            const phoneValidation = validatePhone(phone);
            if (!phoneValidation.valid) {
                return res.status(400).json({ success: false, message: phoneValidation.message });
            }
            cleanPhone = phoneValidation.cleanPhone;
        }

        // Duplicate CNIC for another employee
        if (cleanCNIC) {
            const [existingCNIC] = await db.query(
                'SELECT id FROM employees WHERE cnic = ? AND id != ?',
                [cleanCNIC, id]
            );
            if (existingCNIC.length > 0) {
                return res.status(400).json({ success: false, message: 'CNIC already exists for another employee' });
            }
        }

        // Working days
        let storedWorkingDays = undefined;   // undefined = don't change the column
        const effectiveType   = employee_type;

        if (effectiveType && FLEXIBLE_TYPES.includes(effectiveType)) {
            if (working_days !== undefined) {
                if (working_days === null || (Array.isArray(working_days) && working_days.length === 0)) {
                    return res.status(400).json({
                        success: false,
                        message: `working_days is required for employee type "${effectiveType}"`
                    });
                }
                const wdValidation = validateWorkingDays(working_days);
                if (!wdValidation.valid) {
                    return res.status(400).json({ success: false, message: wdValidation.message });
                }
                storedWorkingDays = JSON.stringify(wdValidation.cleanDays);
            }
        } else if (effectiveType === 'full_time') {
            storedWorkingDays = null;   // clear any previously stored custom days
        }

        // Build SET clause dynamically to avoid using db.raw (which may not exist on all adapters)
      const setClauses = [
    'full_name = ?',
    'cnic = ?',
    'phone = ?',
    'address = ?',
    'employee_type = ?',
    'joining_date = ?',
    'contract_start_date = ?',
    'contract_end_date = ?',
    'status = ?',
    'gender = ?',
    'leave_template_id = ?',
    'monthly_hours_target = ?'
];
const setValues = [
    full_name,
    cleanCNIC,
    cleanPhone,
    address,
    employee_type,
    joining_date,
    contract_start_date,
    contract_end_date,
    status,
    gender || 'male',
    leave_template_id || null,
    req.body.monthly_hours_target || 160
];
       // Only update working_days if we have a new value to set
if (storedWorkingDays !== undefined) {
    setClauses.push('working_days = ?');
    setValues.push(storedWorkingDays);
}

// Handle earned_leave_enabled
if (earned_leave_enabled !== undefined) {
    setClauses.push('earned_leave_enabled = ?');
    setValues.push(earned_leave_enabled ? 1 : 0);
}

setValues.push(id);

        const [result] = await db.query(
            `UPDATE employees SET ${setClauses.join(', ')} WHERE id = ?`,
            setValues
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Employee not found' });
        }

        res.json({ success: true, message: 'Employee updated successfully' });
    } catch (error) {
        console.error('Update employee error:', error);
        res.status(500).json({ success: false, message: 'Error updating employee' });
    }
};

// ─── DELETE EMPLOYEE ──────────────────────────────────────────────────────────
const deleteEmployee = async (req, res) => {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        const { id } = req.params;

        const [employees] = await connection.query('SELECT user_id FROM employees WHERE id = ?', [id]);
        if (employees.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: 'Employee not found' });
        }

        const userId = employees[0].user_id;

        await connection.query('DELETE FROM leave_requests WHERE employee_id = ?', [id]);
        await connection.query('DELETE FROM attendance WHERE employee_id = ?', [id]);
        await connection.query('DELETE FROM leaves WHERE employee_id = ?', [id]);
        await connection.query('DELETE FROM employees WHERE id = ?', [id]);
        await connection.query('DELETE FROM users WHERE id = ?', [userId]);

        await connection.commit();

        res.json({ success: true, message: 'Employee deleted successfully' });
    } catch (error) {
        await connection.rollback();
        console.error('Delete employee error:', error);
        res.status(500).json({ success: false, message: 'Error deleting employee' });
    } finally {
        connection.release();
    }
};

// ─── GET EMPLOYEE PROFILE (self) ──────────────────────────────────────────────
const getEmployeeProfile = async (req, res) => {
    try {
        const userId = req.user.id;
        const currentYear = new Date().getFullYear();

        const [employees] = await db.query(`
            SELECT
                e.*,
                u.email,
                u.role,
                lt.name             AS leave_template_name,
                lt.casual_leaves    AS tpl_casual,
                lt.sick_leaves      AS tpl_sick,
                lt.earned_leaves    AS tpl_earned,
                lt.maternity_leaves AS tpl_maternity,
                IFNULL(l.total_leaves,   (lt.casual_leaves + lt.sick_leaves + lt.earned_leaves + COALESCE((CASE WHEN e.gender = 'female' THEN lt.maternity_leaves ELSE 0 END), 0))) AS total_leaves,
                IFNULL(l.used_leaves,     0) AS used_leaves,
                (IFNULL(l.total_leaves,   (lt.casual_leaves + lt.sick_leaves + lt.earned_leaves + COALESCE((CASE WHEN e.gender = 'female' THEN lt.maternity_leaves ELSE 0 END), 0))) - IFNULL(l.used_leaves, 0)) AS remaining_leaves,
                IFNULL(l.casual_total,   IFNULL(lt.casual_leaves, 10)) AS casual_total,
                IFNULL(l.casual_used,     0) AS casual_used,
                IFNULL(l.sick_total,      IFNULL(lt.sick_leaves, 8)) AS sick_total,
                IFNULL(l.sick_used,       0) AS sick_used,
                IFNULL(l.earned_total,   IFNULL(lt.earned_leaves, 14)) AS earned_total,
                IFNULL(l.earned_used,     0) AS earned_used,
                IFNULL(l.earned_carried,  0) AS earned_carried,
                IFNULL(l.maternity_total, COALESCE((CASE WHEN e.gender = 'female' THEN lt.maternity_leaves ELSE 0 END), 0)) AS maternity_total,
                IFNULL(l.maternity_used,  0) AS maternity_used
            FROM employees e
            JOIN users u ON e.user_id = u.id
            LEFT JOIN leave_templates lt ON e.leave_template_id = lt.id
            LEFT JOIN leaves l ON e.id = l.employee_id AND l.year = ?
            WHERE u.id = ?
        `, [currentYear, userId]);

        if (employees.length === 0) {
            return res.status(404).json({ success: false, message: 'Employee profile not found' });
        }

        const employee = employees[0];
        employee.effective_working_days = parseWorkingDays(employee.working_days);

        res.json({ success: true, data: employee });
    } catch (error) {
        console.error('Get employee profile error:', error);
        res.status(500).json({ success: false, message: 'Error fetching employee profile' });
    }
};

module.exports = {
    getAllEmployees,
    getEmployeeById,
    createEmployee,
    updateEmployee,
    deleteEmployee,
    getEmployeeProfile
};