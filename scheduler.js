const cron = require('node-cron');
const db = require('../../config/database');
const { sendEmail } = require('../../config/email');
const { contractExpiryReminder } = require('../utils/emailTemplates');
const { getTodayDatePakistan, formatDateInPakistan } = require('../utils/timezone');
const { autoCheckout } = require('../controllers/attendanceController');
const { cleanupLateProofImages } = require('../controllers/attendanceController');


const startScheduler = () => {
    console.log('📅 Scheduler started (Pakistan Time - PKT)');

    // Auto checkout - runs every  minute and checks if time matches configured time
cron.schedule('*/2 * * * *', async () => {        try {
            const [settings] = await db.query('SELECT auto_checkout_time FROM company_settings ORDER BY id DESC LIMIT 1');
            
            if (settings.length > 0) {
                const configuredTime = settings[0].auto_checkout_time?.substring(0, 5); // HH:MM
                const now = new Date();
                const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                
if (currentTime >= configuredTime) {
                    console.log(`🔚 Auto-checkout triggered at ${currentTime}`);
                    await autoCheckout();
                }
            }
        } catch (error) {
            console.error('Auto checkout error:', error);
        }
    }, {
        timezone: "Asia/Karachi"
    });

    // Check contract expiry every day at 9:00 AM PKT
    cron.schedule('0 9 * * *', async () => {
        console.log('🔍 Checking contract expiries...');
        try {
            const pakistanToday = new Date();
            const ninetyDaysFromNow = new Date(pakistanToday.getTime() + (90 * 24 * 60 * 60 * 1000));
            const targetDate = formatDateInPakistan(ninetyDaysFromNow, 'yyyy-MM-dd');

            const [employees] = await db.query(`
                SELECT 
                    e.id, e.full_name, e.employee_type, e.contract_start_date, 
                    e.contract_end_date, u.email
                FROM employees e
                JOIN users u ON e.user_id = u.id
                WHERE e.status = 'active' 
                  AND e.contract_end_date IS NOT NULL
                  AND DATE(e.contract_end_date) = ?
            `, [targetDate]);

            const [admins] = await db.query(`SELECT email FROM admins WHERE is_active = 1`);
            const adminEmails = admins.map(a => a.email);

            for (const emp of employees) {
                const contractStart = emp.contract_start_date 
                    ? formatDateInPakistan(new Date(emp.contract_start_date), 'MMMM dd, yyyy')
                    : 'N/A';
                const contractEnd = formatDateInPakistan(new Date(emp.contract_end_date), 'MMMM dd, yyyy');
                const daysRemaining = Math.ceil((new Date(emp.contract_end_date) - new Date()) / (1000 * 60 * 60 * 24));

                const emailHtml = contractExpiryReminder({
                    employeeName: emp.full_name,
                    email: emp.email,
                    employeeType: (emp.employee_type || '').replace('_', ' '),
                    contractStart,
                    contractEnd,
                    daysRemaining,
                    monthsRemaining: 3
                });

                for (const adminEmail of adminEmails) {
                    await sendEmail({
                        to: adminEmail,
                        subject: `⚠️ Contract Expiry Alert: ${emp.full_name} - ${daysRemaining} days remaining`,
                        html: emailHtml
                    });
                }
                console.log(`✅ Contract expiry alert sent for ${emp.full_name}`);
            }

            if (employees.length === 0) {
                console.log('No contracts expiring in 90 days');
            }
        } catch (error) {
            console.error('Contract expiry check error:', error);
        }
    }, {
        timezone: "Asia/Karachi"
    });

    // Check at 30 days and 7 days
    [30, 7].forEach(days => {
        cron.schedule('0 9 * * *', async () => {
            try {
                const pakistanToday = new Date();
                const targetDate = new Date(pakistanToday.getTime() + (days * 24 * 60 * 60 * 1000));
                const targetDateStr = formatDateInPakistan(targetDate, 'yyyy-MM-dd');

                const [employees] = await db.query(`
                    SELECT 
                        e.id, e.full_name, e.employee_type, e.contract_start_date, 
                        e.contract_end_date, u.email
                    FROM employees e
                    JOIN users u ON e.user_id = u.id
                    WHERE e.status = 'active' 
                      AND e.contract_end_date IS NOT NULL
                      AND DATE(e.contract_end_date) = ?
                `, [targetDateStr]);

                const [admins] = await db.query(`SELECT email FROM admins WHERE is_active = 1`);
                const adminEmails = admins.map(a => a.email);

                for (const emp of employees) {
                    const contractEnd = formatDateInPakistan(new Date(emp.contract_end_date), 'MMMM dd, yyyy');
                    const daysRemaining = Math.ceil((new Date(emp.contract_end_date) - new Date()) / (1000 * 60 * 60 * 24));

                    const emailHtml = contractExpiryReminder({
                        employeeName: emp.full_name,
                        email: emp.email,
                        employeeType: (emp.employee_type || '').replace('_', ' '),
                        contractStart: emp.contract_start_date ? formatDateInPakistan(new Date(emp.contract_start_date), 'MMMM dd, yyyy') : 'N/A',
                        contractEnd,
                        daysRemaining,
                        monthsRemaining: Math.round(daysRemaining / 30)
                    });

                    for (const adminEmail of adminEmails) {
                        await sendEmail({
                            to: adminEmail,
                            subject: `⚠️ Contract Expiry: ${emp.full_name} - ${daysRemaining} days remaining`,
                            html: emailHtml
                        });
                    }
                    console.log(`✅ ${days}-day contract alert sent for ${emp.full_name}`);
                }
            } catch (error) {
                console.error(`${days}-day contract check error:`, error);
            }
        }, {
            timezone: "Asia/Karachi"
        });
        cron.schedule('0 2 * * *', async () => {
    console.log('🧹 Cleaning up old late proof images...');
    try {
        await cleanupLateProofImages();
    } catch (error) {
        console.error('Late proof cleanup error:', error);
    }
}, {
    timezone: "Asia/Karachi"
});
    });
};

module.exports = { startScheduler };