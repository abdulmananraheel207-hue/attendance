const db = require('../../config/database');

// ─── GET ALL TEMPLATES ────────────────────────────────────────────────────────
const getTemplates = async (req, res) => {
    try {
        const [templates] = await db.query(
            'SELECT * FROM leave_templates ORDER BY is_default DESC, created_at ASC'
        );
        res.json({ success: true, data: templates });
    } catch (error) {
        console.error('Get templates error:', error);
        res.status(500).json({ success: false, message: 'Error fetching leave templates' });
    }
};

// ─── CREATE TEMPLATE ─────────────────────────────────────────────────────────
const createTemplate = async (req, res) => {
    try {
        const {
            name,
            casual_leaves,
            sick_leaves,
            earned_leaves,
            earned_leave_max_carry,
            maternity_leaves
        } = req.body;

        if (!name || !name.trim()) {
            return res.status(400).json({ success: false, message: 'Template name is required' });
        }
        if (casual_leaves == null || sick_leaves == null || earned_leaves == null) {
            return res.status(400).json({ success: false, message: 'casual_leaves, sick_leaves and earned_leaves are required' });
        }

        const [result] = await db.query(
            `INSERT INTO leave_templates
                (name, is_default, casual_leaves, sick_leaves, earned_leaves, earned_leave_max_carry, maternity_leaves)
             VALUES (?, FALSE, ?, ?, ?, ?, ?)`,
            [
                name.trim(),
                parseInt(casual_leaves),
                parseInt(sick_leaves),
                parseInt(earned_leaves),
                parseInt(earned_leave_max_carry) || 28,
                parseInt(maternity_leaves) || 0
            ]
        );

        res.status(201).json({
            success: true,
            message: 'Leave template created successfully',
            data: { id: result.insertId }
        });
    } catch (error) {
        console.error('Create template error:', error);
        res.status(500).json({ success: false, message: 'Error creating leave template' });
    }
};

// ─── UPDATE TEMPLATE ─────────────────────────────────────────────────────────
const updateTemplate = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            name,
            casual_leaves,
            sick_leaves,
            earned_leaves,
            earned_leave_max_carry,
            maternity_leaves
        } = req.body;

        // Protect the default template's core structure — name can still be changed
        const [rows] = await db.query('SELECT is_default FROM leave_templates WHERE id = ?', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Template not found' });
        }

        if (!name || !name.trim()) {
            return res.status(400).json({ success: false, message: 'Template name is required' });
        }

        const [result] = await db.query(
            `UPDATE leave_templates
             SET name = ?, casual_leaves = ?, sick_leaves = ?, earned_leaves = ?,
                 earned_leave_max_carry = ?, maternity_leaves = ?
             WHERE id = ?`,
            [
                name.trim(),
                parseInt(casual_leaves),
                parseInt(sick_leaves),
                parseInt(earned_leaves),
                parseInt(earned_leave_max_carry) || 28,
                parseInt(maternity_leaves) || 0,
                id
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Template not found' });
        }

        res.json({ success: true, message: 'Leave template updated successfully' });
    } catch (error) {
        console.error('Update template error:', error);
        res.status(500).json({ success: false, message: 'Error updating leave template' });
    }
};

// ─── DELETE TEMPLATE ─────────────────────────────────────────────────────────
const deleteTemplate = async (req, res) => {
    try {
        const { id } = req.params;

        const [rows] = await db.query('SELECT is_default FROM leave_templates WHERE id = ?', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Template not found' });
        }
        if (rows[0].is_default) {
            return res.status(400).json({
                success: false,
                message: 'The default Pakistan Labour Law template cannot be deleted'
            });
        }

        // Re-assign employees using this template to the default one
        const [defaults] = await db.query('SELECT id FROM leave_templates WHERE is_default = TRUE LIMIT 1');
        if (defaults.length > 0) {
            await db.query(
                'UPDATE employees SET leave_template_id = ? WHERE leave_template_id = ?',
                [defaults[0].id, id]
            );
        }

        await db.query('DELETE FROM leave_templates WHERE id = ?', [id]);

        res.json({ success: true, message: 'Template deleted and affected employees moved to default template' });
    } catch (error) {
        console.error('Delete template error:', error);
        res.status(500).json({ success: false, message: 'Error deleting leave template' });
    }
};


// ─── YEAR-END CARRY FORWARD ──────────────────────────────────────────────────
const runYearEndCarryForward = async (req, res) => {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        const { year, custom_carry_forward } = req.body;
        const targetYear = year || new Date().getFullYear();
        const nextYear = targetYear + 1;

        // Fetch all active employees with their current year leave balances
        const [employees] = await connection.query(`
            SELECT 
                e.id,
                e.employee_type,
                e.working_days,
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
                    // Full-time: standard carry-forward logic
                    const unusedEarned = emp.earned_remaining || 0;
                    const maxCarry = emp.earned_leave_max_carry || 28;
                    carryForward = Math.min(unusedEarned, maxCarry);
                } else {
                    // Non-full-time: check custom carry-forward from request
                    if (custom_carry_forward && custom_carry_forward[emp.id] !== undefined) {
                        const customValue = parseInt(custom_carry_forward[emp.id]) || 0;
                        const unusedEarned = emp.earned_remaining || 0;
                        
                        if (customValue > unusedEarned) {
                            errors.push({
                                employee_id: emp.id,
                                message: `Cannot carry forward more than available earned leaves (${unusedEarned} available)`
                            });
                            continue;
                        }
                        carryForward = customValue;
                    } else {
                        // If no custom value provided, default to 0 for non-full-time
                        carryForward = 0;
                    }
                }

                // Check if next year's leave record already exists
                const [existingNextYear] = await connection.query(
                    'SELECT id, earned_carried FROM leaves WHERE employee_id = ? AND year = ?',
                    [emp.id, nextYear]
                );

                if (existingNextYear.length > 0) {
                    // Update existing next year record
                    await connection.query(
                        'UPDATE leaves SET earned_carried = earned_carried + ? WHERE employee_id = ? AND year = ?',
                        [carryForward, emp.id, nextYear]
                    );
                } else {
                    // Fetch template for this employee to get default values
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

                    // Get employee gender for maternity leave calculation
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
                    employee_type: emp.employee_type,
                    carried_forward: carryForward
                });
            } catch (empError) {
                console.error(`Error processing employee ${emp.id}:`, empError);
                errors.push({
                    employee_id: emp.id,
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
    getTemplates,
    createTemplate,
    updateTemplate,
    deleteTemplate,
    runYearEndCarryForward
};