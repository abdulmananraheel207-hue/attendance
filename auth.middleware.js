const jwt = require('jsonwebtoken');
const db = require('../../config/database');

const protect = async (req, res, next) => {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
        return res.status(401).json({ success: false, message: 'Not authorized, no token' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        // Check admins table first (super_admin and sub_admin)
        const [admins] = await db.query(
            'SELECT id, email, role, is_active FROM admins WHERE id = ?',
            [decoded.id]
        );

        if (admins.length > 0 && admins[0].is_active) {
            req.user = admins[0];
            req.user.is_admin = true;
            return next();
        }

        // If not admin, check users table (employees)
        const [users] = await db.query(
            'SELECT id, email, role, is_active FROM users WHERE id = ?',
            [decoded.id]
        );

        if (users.length === 0 || !users[0].is_active) {
            return res.status(401).json({ success: false, message: 'Not authorized' });
        }

        req.user = users[0];
        req.user.is_admin = false;
        next();
    } catch (error) {
        return res.status(401).json({ success: false, message: 'Not authorized, invalid token' });
    }
};

// Super admin only
const adminOnly = (req, res, next) => {
    if (req.user.role !== 'super_admin') {
        return res.status(403).json({ success: false, message: 'Super admin access required' });
    }
    next();
};

// Both super_admin AND sub_admin pass — granular permission checks
// happen inside the controllers / via the permissions middleware
const anyAdmin = (req, res, next) => {
    if (req.user.role !== 'super_admin' && req.user.role !== 'sub_admin') {
        return res.status(403).json({ success: false, message: 'Admin access required' });
    }
    next();
};

module.exports = { protect, adminOnly, anyAdmin };