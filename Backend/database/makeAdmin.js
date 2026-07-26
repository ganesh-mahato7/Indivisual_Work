/**
 * makeAdmin.js — Grant admin privileges to a user.
 *
 * Usage:
 *   node database/makeAdmin.js your@email.com
 *
 * What it does:
 * - Sets is_admin = TRUE
 * - Sets is_verified = TRUE (admins must be verified)
 *
 * Run this ONCE after registering your account through the app.
 * Never share admin credentials.
 */
require('dotenv').config()
const { Pool } = require('pg')

const pool = new Pool({
  host:     process.env.DB_HOST,
  port:     process.env.DB_PORT,
  database: process.env.DB_NAME,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
})

const email = process.argv[2]

if (!email) {
  console.error('❌  Usage: node database/makeAdmin.js your@email.com')
  process.exit(1)
}

;(async () => {
  try {
    const { rows } = await pool.query(
      `UPDATE users
       SET is_admin = TRUE, is_verified = TRUE
       WHERE email = $1
       RETURNING id, username, email, is_admin, is_verified`,
      [email]
    )

    if (!rows[0]) {
      console.error(`❌  No user found with email: ${email}`)
      console.error('    Register through the app first, then run this script.')
      process.exit(1)
    }

    console.log(`✅  ${rows[0].username} (${rows[0].email}) is now an admin`)
    console.log(`    is_admin:    ${rows[0].is_admin}`)
    console.log(`    is_verified: ${rows[0].is_verified}`)
  } catch (err) {
    console.error('❌  Error:', err.message)
  } finally {
    pool.end()
  }
})()