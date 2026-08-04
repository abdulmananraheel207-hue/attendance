const db = require('../../config/database');

// Get company settings
const getCompanySettings = async (req, res) => {
    try {
        const [settings] = await db.query(
            `SELECT late_threshold, auto_checkout_time, office_start_time, office_end_time 
             FROM company_settings 
             ORDER BY id DESC LIMIT 1`
        );
        
        if (settings.length === 0) {
            return res.json({
                success: true,
                data: {
                    late_threshold: '10:15:00',
                    auto_checkout_time: '20:00:00',
                    office_start_time: '09:00:00',
                    office_end_time: '18:00:00'
                }
            });
        }
        
        res.json({ success: true, data: settings[0] });
    } catch (error) {
        console.error('Get settings error:', error);
        res.status(500).json({ success: false, message: 'Error fetching settings' });
    }
};

// Update company settings
const updateCompanySettings = async (req, res) => {
    try {
        const { late_threshold, auto_checkout_time, office_start_time, office_end_time } = req.body;
        
        if (!late_threshold || !auto_checkout_time || !office_start_time || !office_end_time) {
            return res.status(400).json({ success: false, message: 'All time fields are required' });
        }
        
        const [existing] = await db.query('SELECT id FROM company_settings LIMIT 1');
        
        if (existing.length > 0) {
            await db.query(
                `UPDATE company_settings 
                 SET late_threshold = ?, auto_checkout_time = ?, 
                     office_start_time = ?, office_end_time = ?, updated_by = ?
                 WHERE id = ?`,
                [late_threshold, auto_checkout_time, office_start_time, office_end_time, req.user.id, existing[0].id]
            );
        } else {
            await db.query(
                `INSERT INTO company_settings (late_threshold, auto_checkout_time, office_start_time, office_end_time, updated_by)
                 VALUES (?, ?, ?, ?, ?)`,
                [late_threshold, auto_checkout_time, office_start_time, office_end_time, req.user.id]
            );
        }
        
        res.json({ success: true, message: 'Company settings updated successfully' });
    } catch (error) {
        console.error('Update settings error:', error);
        res.status(500).json({ success: false, message: 'Error updating settings' });
    }
};

module.exports = { getCompanySettings, updateCompanySettings };