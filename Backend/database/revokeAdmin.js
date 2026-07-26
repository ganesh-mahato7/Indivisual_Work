/**
 * revokeAdmin.js — Remove admin privileges from a user.
 *
 * Usage:
 *   node database/revokeAdmin.js their@email.com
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
  console.error('❌  Usage: node database/revokeAdmin.js their@email.com')
  process.exit(1)
}

;(async () => {
  try {
    const { rows } = await pool.query(
      `UPDATE users
       SET is_admin = FALSE
       WHERE email = $1
       RETURNING id, username, email, is_admin`,
      [email]
    )

    if (!rows[0]) {
      console.error(`❌  No user found with email: ${email}`)
      process.exit(1)
    }

    console.log(`✅  ${rows[0].username} (${rows[0].email}) admin revoked`)
  } catch (err) {
    console.error('❌  Error:', err.message)
  } finally {
    pool.end()
  }
})()