const db = require('../../config/database');

const requirePerm = (permColumn) => async (req, res, next) => {
  try {
    const { role, id } = req.user;

    // Super-admin bypasses everything
    if (role === 'super_admin') return next();
    
    // Regular employees can apply for their own leave and mark attendance
    if (role === 'employee' && (permColumn === 'perm_leaves_apply' || permColumn === 'perm_attendance_mark')) {
      return next();
    }

    if (role !== 'sub_admin') {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const [rows] = await db.query(
      `SELECT \`${permColumn}\` AS granted FROM sub_admin_permissions WHERE admin_id = ?`,
      [id]
    );

    if (rows.length === 0 || !rows[0].granted) {
      return res.status(403).json({
        success: false,
        message: `You do not have permission: ${permColumn.replace('perm_', '').replace(/_/g, ' ')}`
      });
    }

    next();
  } catch (err) {
    console.error('requirePerm middleware error:', err);
    res.status(500).json({ success: false, message: 'Permission check failed' });
  }
};

const loadPermissions = async (req, res, next) => {
  try {
    const { role, id } = req.user;
    if (role === 'super_admin') {
      req.permissions = {
        perm_employees_view: 1, perm_employees_add: 1,
        perm_employees_edit: 1, perm_employees_delete: 1,
        perm_attendance_view: 1, perm_attendance_mark: 1,
        perm_leaves_view: 1, perm_leaves_apply: 1,
        perm_leaves_approve: 1, perm_leaves_balance_edit: 1,
        perm_leaves_templates: 1, perm_leaves_carry_forward: 1,
        perm_settings_manage: 1,  
      };
      return next();
    }

    if (role === 'sub_admin') {
      const [rows] = await db.query(
        'SELECT * FROM sub_admin_permissions WHERE admin_id = ?', [id]
      );
      req.permissions = rows.length > 0 ? rows[0] : {};
    } else {
      req.permissions = {
        perm_employees_view: 0, perm_employees_add: 0,
        perm_employees_edit: 0, perm_employees_delete: 0,
        perm_attendance_view: 0, perm_attendance_mark: 1,
        perm_leaves_view: 0, perm_leaves_apply: 1,
        perm_leaves_approve: 0, perm_leaves_balance_edit: 0,
        perm_leaves_templates: 0, perm_leaves_carry_forward: 0,
        perm_settings_manage: 0,  
      };
    }
    next();
  } catch (err) {
    console.error('loadPermissions error:', err);
    res.status(500).json({ success: false, message: 'Permission load failed' });
  }
};

module.exports = { requirePerm, loadPermissions };