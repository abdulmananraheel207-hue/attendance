// src/utils/seedAdmin.js
const bcrypt = require('bcryptjs');
const db = require('../../config/database');

const seedAdmins = async () => {
  try {
    console.log('🌱 Seeding Admins...\n');

    // ✅ Fixed email (removed trailing space)
    const adminsData = [
      {
        email: 'abdulmananraheel207@gmail.com',
        password: 'manan123',
        fullName: 'System Administrator',
        role: 'super_admin'
      }
    ];

    let created = 0;
    let skipped = 0;

    for (const adminData of adminsData) {
      // Check if admin already exists
      const [existingAdmin] = await db.query(
        'SELECT id FROM admins WHERE email = ?',
        [adminData.email]
      );

      if (existingAdmin.length > 0) {
        console.log(`⚠️  Admin already exists: ${adminData.email}`);
        skipped++;
        continue;
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(adminData.password, 10);

      // Create admin
      const [result] = await db.query(
        `INSERT INTO admins (email, password, full_name, role, is_active) 
         VALUES (?, ?, ?, ?, ?)`,
        [adminData.email, hashedPassword, adminData.fullName, adminData.role, true]
      );

      console.log(`✅ Created: ${adminData.fullName} (${adminData.role})`);
      created++;
    }

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`📊 Summary: ${created} created, ${skipped} skipped`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    if (created > 0) {
      console.log('\n📋 Admin Credentials:');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━');
      adminsData.forEach(admin => {
        console.log(`👤 ${admin.fullName}`);
        console.log(`   📧 ${admin.email}`);
        console.log(`   🔑 ${admin.password}`);
        console.log(`   🎯 ${admin.role}`);
        console.log('');
      });
    }

  } catch (error) {
    console.error('❌ Error seeding admins:', error.message);
  } finally {
    process.exit();
  }
};

// Run seeder
seedAdmins();