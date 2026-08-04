const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../../config/database');

const generateToken = (id, role) => {
    return jwt.sign({ id, role }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRE || '7d'
    });
};

const login = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ success: false, message: 'Email and password are required' });
        }

        // ✅ FIRST: Check admins table
        const [admins] = await db.query(
            `SELECT id, email, password, full_name, role, is_active 
             FROM admins 
             WHERE email = ? AND is_active = true`,
            [email]
        );

        if (admins.length > 0) {
            const admin = admins[0];
            const isPasswordValid = await bcrypt.compare(password, admin.password);

            if (!isPasswordValid) {
                return res.status(401).json({ success: false, message: 'Invalid email or password' });
            }

            // Update last login
            await db.query('UPDATE admins SET last_login = NOW() WHERE id = ?', [admin.id]);

            const token = generateToken(admin.id, admin.role);

            return res.json({
                success: true,
                data: {
                    token,
                    user: {
                        id: admin.id,
                        email: admin.email,
                        full_name: admin.full_name,
                        role: admin.role,
                        is_admin: true
                    }
                }
            });
        }

        // ✅ SECOND: If not admin, check users/employees table
        const [users] = await db.query(
            `SELECT u.*, e.id as employee_id, e.full_name
             FROM users u 
             LEFT JOIN employees e ON u.id = e.user_id 
             WHERE u.email = ? AND u.is_active = true`,
            [email]
        );

        if (users.length === 0) {
            return res.status(401).json({ success: false, message: 'Invalid email or password' });
        }

        const user = users[0];
        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
            return res.status(401).json({ success: false, message: 'Invalid email or password' });
        }

        const token = generateToken(user.id, user.role);

        res.json({
            success: true,
            data: {
                token,
                user: {
                    id: user.id,
                    email: user.email,
                    full_name: user.full_name,
                    role: user.role,
                    employee_id: user.employee_id || null,
                    is_admin: false
                }
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ success: false, message: 'Error during login' });
    }
};

const logout = (req, res) => {
    res.json({ success: true, message: 'Logged out successfully' });
};

const getCurrentUser = async (req, res) => {
    try {
        // ✅ Check if user is admin first
        const [admins] = await db.query(
            `SELECT id, email, full_name, role 
             FROM admins 
             WHERE id = ? AND is_active = true`,
            [req.user.id]
        );

        if (admins.length > 0) {
            return res.json({ 
                success: true, 
                data: {
                    ...admins[0],
                    is_admin: true
                }
            });
        }

        // ✅ If not admin, check users table
        const [users] = await db.query(
            `SELECT u.id, u.email, u.role, e.id as employee_id, e.full_name, e.cnic, e.phone, e.employee_type
             FROM users u 
             LEFT JOIN employees e ON u.id = e.user_id 
             WHERE u.id = ?`,
            [req.user.id]
        );

        if (users.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        res.json({ 
            success: true, 
            data: {
                ...users[0],
                is_admin: false
            }
        });
    } catch (error) {
        console.error('Get current user error:', error);
        res.status(500).json({ success: false, message: 'Error fetching user data' });
    }
};

const changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword) {
            return res.status(400).json({ success: false, message: 'Both passwords are required' });
        }

        if (newPassword.length < 6) {
            return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
        }

        // ✅ Check which table the user is in
        const [admins] = await db.query('SELECT password FROM admins WHERE id = ?', [req.user.id]);
        
        if (admins.length > 0) {
            // User is admin
            const isPasswordValid = await bcrypt.compare(currentPassword, admins[0].password);
            if (!isPasswordValid) {
                return res.status(401).json({ success: false, message: 'Current password is incorrect' });
            }

            const hashedPassword = await bcrypt.hash(newPassword, 10);
            await db.query('UPDATE admins SET password = ? WHERE id = ?', [hashedPassword, req.user.id]);
            
            return res.json({ success: true, message: 'Password changed successfully' });
        }

        // Check users table
        const [users] = await db.query('SELECT password FROM users WHERE id = ?', [req.user.id]);

        if (users.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        const isPasswordValid = await bcrypt.compare(currentPassword, users[0].password);
        if (!isPasswordValid) {
            return res.status(401).json({ success: false, message: 'Current password is incorrect' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await db.query('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, req.user.id]);

        res.json({ success: true, message: 'Password changed successfully' });
    } catch (error) {
        console.error('Change password error:', error);
        res.status(500).json({ success: false, message: 'Error changing password' });
    }
};

module.exports = { login, logout, getCurrentUser, changePassword };