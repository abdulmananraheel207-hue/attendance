// controllers/subAdminController.js
const bcrypt = require('bcryptjs');
const db     = require('../../config/database');

// ─── PERMISSION COLUMNS (order matters for INSERT) ───────────────────────────
const PERM_COLUMNS = [
  'perm_employees_view',
  'perm_employees_add',
  'perm_employees_edit',
  'perm_employees_delete',
  'perm_attendance_view',
  'perm_attendance_mark',
  'perm_leaves_view',
  'perm_leaves_apply',
  'perm_leaves_approve',
  'perm_leaves_balance_edit',
  'perm_leaves_templates',
  'perm_leaves_carry_forward',
  'perm_settings_manage'
];

/** Safely extract only known perm columns from a request body object. */
const extractPerms = (body) => {
  const perms = {};
  for (const col of PERM_COLUMNS) {
    perms[col] = body[col] ? 1 : 0;
  }
  return perms;
};

// ─── GET ALL SUB-ADMINS ───────────────────────────────────────────────────────
const getSubAdmins = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT
        a.id, a.email, a.full_name, a.role, a.is_active,
        a.last_login, a.created_at,
        sap.perm_employees_view,  sap.perm_employees_add,
        sap.perm_employees_edit,  sap.perm_employees_delete,
        sap.perm_attendance_view, sap.perm_attendance_mark,
        sap.perm_leaves_view,     sap.perm_leaves_apply,
        sap.perm_leaves_approve,  sap.perm_leaves_balance_edit,
        sap.perm_leaves_templates, sap.perm_leaves_carry_forward
      FROM admins a
      LEFT JOIN sub_admin_permissions sap ON sap.admin_id = a.id
      WHERE a.role = 'sub_admin'
      ORDER BY a.created_at DESC
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('getSubAdmins error:', err);
    res.status(500).json({ success: false, message: 'Error fetching sub-admins' });
  }
};

// ─── GET SINGLE SUB-ADMIN ─────────────────────────────────────────────────────
const getSubAdminById = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.query(`
      SELECT
        a.id, a.email, a.full_name, a.role, a.is_active, a.created_at,
        sap.perm_employees_view,  sap.perm_employees_add,
        sap.perm_employees_edit,  sap.perm_employees_delete,
        sap.perm_attendance_view, sap.perm_attendance_mark,
        sap.perm_leaves_view,     sap.perm_leaves_apply,
        sap.perm_leaves_approve,  sap.perm_leaves_balance_edit,
        sap.perm_leaves_templates, sap.perm_leaves_carry_forward
      FROM admins a
      LEFT JOIN sub_admin_permissions sap ON sap.admin_id = a.id
      WHERE a.id = ? AND a.role = 'sub_admin'
    `, [id]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Sub-admin not found' });
    }
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    console.error('getSubAdminById error:', err);
    res.status(500).json({ success: false, message: 'Error fetching sub-admin' });
  }
};

// ─── CREATE SUB-ADMIN ─────────────────────────────────────────────────────────
const createSubAdmin = async (req, res) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const { email, password, full_name } = req.body;

    if (!email || !password || !full_name) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'email, password and full_name are required' });
    }

    // Unique email check
    const [existing] = await connection.query('SELECT id FROM admins WHERE email = ?', [email]);
    if (existing.length > 0) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'Email already in use' });
    }

    const hashed = await bcrypt.hash(password, 12);
    const [adminResult] = await connection.query(
      `INSERT INTO admins (email, password, full_name, role, is_active)
       VALUES (?, ?, ?, 'sub_admin', 1)`,
      [email.trim().toLowerCase(), hashed, full_name.trim()]
    );

    const adminId = adminResult.insertId;
    const perms   = extractPerms(req.body);

    await connection.query(
      `INSERT INTO sub_admin_permissions (admin_id, ${PERM_COLUMNS.join(', ')})
       VALUES (?, ${PERM_COLUMNS.map(() => '?').join(', ')})`,
      [adminId, ...PERM_COLUMNS.map(c => perms[c])]
    );

    await connection.commit();
    res.status(201).json({
      success: true,
      message: 'Sub-admin created successfully',
      data: { id: adminId }
    });
  } catch (err) {
    await connection.rollback();
    console.error('createSubAdmin error:', err);
    res.status(500).json({ success: false, message: 'Error creating sub-admin' });
  } finally {
    connection.release();
  }
};

// ─── UPDATE SUB-ADMIN ─────────────────────────────────────────────────────────
const updateSubAdmin = async (req, res) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const { id } = req.params;
    const { email, password, full_name, is_active } = req.body;

    const [rows] = await connection.query(
      'SELECT id FROM admins WHERE id = ? AND role = ?', [id, 'sub_admin']
    );
    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Sub-admin not found' });
    }

    // Build dynamic SET for admins row
    const sets   = [];
    const values = [];

    if (full_name)  { sets.push('full_name = ?');  values.push(full_name.trim()); }
    if (email)      { sets.push('email = ?');       values.push(email.trim().toLowerCase()); }
    if (is_active !== undefined) { sets.push('is_active = ?'); values.push(is_active ? 1 : 0); }
    if (password)   {
      const hashed = await bcrypt.hash(password, 12);
      sets.push('password = ?');
      values.push(hashed);
    }

    if (sets.length > 0) {
      values.push(id);
      await connection.query(`UPDATE admins SET ${sets.join(', ')} WHERE id = ?`, values);
    }

    // Upsert permissions
    const perms = extractPerms(req.body);
    await connection.query(
      `INSERT INTO sub_admin_permissions (admin_id, ${PERM_COLUMNS.join(', ')})
       VALUES (?, ${PERM_COLUMNS.map(() => '?').join(', ')})
       ON DUPLICATE KEY UPDATE
         ${PERM_COLUMNS.map(c => `${c} = VALUES(${c})`).join(', ')}`,
      [id, ...PERM_COLUMNS.map(c => perms[c])]
    );

    await connection.commit();
    res.json({ success: true, message: 'Sub-admin updated successfully' });
  } catch (err) {
    await connection.rollback();
    console.error('updateSubAdmin error:', err);
    res.status(500).json({ success: false, message: 'Error updating sub-admin' });
  } finally {
    connection.release();
  }
};

// ─── DELETE SUB-ADMIN ─────────────────────────────────────────────────────────
const deleteSubAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.query(
      'SELECT id FROM admins WHERE id = ? AND role = ?', [id, 'sub_admin']
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Sub-admin not found' });
    }
    // sub_admin_permissions row is deleted via CASCADE
    await db.query('DELETE FROM admins WHERE id = ?', [id]);
    res.json({ success: true, message: 'Sub-admin deleted successfully' });
  } catch (err) {
    console.error('deleteSubAdmin error:', err);
    res.status(500).json({ success: false, message: 'Error deleting sub-admin' });
  }
};

// ─── GET MY OWN PERMISSIONS (used by sub-admin after login) ──────────────────
const getMyPermissions = async (req, res) => {
  try {
    const adminId = req.user.id;
    const [rows] = await db.query(
      `SELECT ${PERM_COLUMNS.join(', ')} FROM sub_admin_permissions WHERE admin_id = ?`,
      [adminId]
    );
    if (rows.length === 0) {
      // Sub-admin with no row = zero permissions
      const empty = {};
      PERM_COLUMNS.forEach(c => { empty[c] = 0; });
      return res.json({ success: true, data: empty });
    }
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    console.error('getMyPermissions error:', err);
    res.status(500).json({ success: false, message: 'Error fetching permissions' });
  }
};

module.exports = {
  getSubAdmins,
  getSubAdminById,
  createSubAdmin,
  updateSubAdmin,
  deleteSubAdmin,
  getMyPermissions,
};