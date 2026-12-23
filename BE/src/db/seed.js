/**
 * seed.js — Tạo tài khoản mặc định để test
 * Dùng: npm run db:seed
 */
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { pool } from '../config/db.js'

const SEED_USERS = [
  {
    full_name: 'Admin Test',
    email: 'admin@chatboxai.com',
    password: 'Test1234',
    role: 'admin',
  },
  {
    full_name: 'Người Dùng Test',
    email: 'user@chatboxai.com',
    password: 'Test1234',
    role: 'user',
  },
]

async function seed() {
  console.log('🌱 ChatBoxAI — Seed tài khoản test...')
  let conn
  try {
    conn = await pool.getConnection()
    console.log(`✅ Kết nối OK — Database: ${process.env.DB_NAME || 'chatboxai'}`)

    for (const u of SEED_USERS) {
      // Kiểm tra đã tồn tại chưa
      const [rows] = await conn.query('SELECT id FROM users WHERE email = ? LIMIT 1', [u.email])
      if (rows.length > 0) {
        console.log(`   ⚠️  Đã tồn tại: ${u.email} — bỏ qua.`)
        continue
      }

      const hash = await bcrypt.hash(u.password, 12)
      await conn.query(
        'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)',
        [u.full_name, u.email, hash, u.role],
      )
      console.log(`   ✅ Đã tạo [${u.role}]: ${u.email}`)
    }

    console.log('\n📋 Tài khoản test:')
    console.log('   ┌─────────────────────────────────┬──────────┬────────┐')
    console.log('   │ Email                           │ Password │ Role   │')
    console.log('   ├─────────────────────────────────┼──────────┼────────┤')
    SEED_USERS.forEach((u) => {
      console.log(`   │ ${u.email.padEnd(31)} │ ${u.password.padEnd(8)} │ ${u.role.padEnd(6)} │`)
    })
    console.log('   └─────────────────────────────────┴──────────┴────────┘')
  } catch (err) {
    console.error('❌ Seed thất bại:', err.message)
    process.exit(1)
  } finally {
    if (conn) conn.release()
    await pool.end()
  }
}

seed()
