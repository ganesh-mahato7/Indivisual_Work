/**
 * clearUsers.js — Reset all data for development.
 *
 * Usage:
 *   node database/clearUsers.js
 *
 * WARNING: Deletes ALL users, messages, conversations, friendships.
 * Use only in development. Never run in production.
 *
 * Order matters — delete child tables before parent tables
 * to avoid foreign key constraint violations.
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

;(async () => {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    // Delete in correct order (child → parent)
    await client.query('DELETE FROM refresh_tokens')
    await client.query('DELETE FROM message_receipts')
    await client.query('DELETE FROM messages')
    await client.query('DELETE FROM conversation_members')
    await client.query('DELETE FROM conversations')
    await client.query('DELETE FROM friendships')
    await client.query('DELETE FROM users')

    await client.query('COMMIT')
    console.log('✅  All data cleared — fresh start ready')
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('❌  Error:', err.message)
  } finally {
    client.release()
    pool.end()
  }
})()