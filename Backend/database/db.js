require('dotenv').config()
const { Pool } = require('pg')

/**
 * PostgreSQL connection pool.
 *
 * WHY A POOL:
 * Creating a new DB connection on every request is slow (~100ms).
 * A pool keeps connections alive and reuses them.
 * max: 20 means up to 20 simultaneous DB operations.
 * idleTimeoutMillis: close connections unused for 30 seconds.
 * connectionTimeoutMillis: fail fast if DB unreachable.
 */
const pool = new Pool({
  host:                    process.env.DB_HOST,
  port:                    process.env.DB_PORT,
  database:                process.env.DB_NAME,
  user:                    process.env.DB_USER,
  password:                process.env.DB_PASSWORD,
  max:                     20,
  idleTimeoutMillis:       30000,
  connectionTimeoutMillis: 2000,
})

// Log unexpected errors without crashing the server
pool.on('error', (err) => {
  console.error('Unexpected DB pool error:', err.message)
})

/**
 * query() — execute a single parameterised SQL statement.
 *
 * SECURITY: Always use $1, $2 placeholders — NEVER string concatenation.
 * Parameterised queries prevent SQL injection entirely.
 *
 * Example:
 *   query('SELECT * FROM users WHERE email = $1', [email])
 *   NOT: query(`SELECT * FROM users WHERE email = '${email}'`)
 */
const query = (text, params) => pool.query(text, params)

/**
 * getClient() — get a raw client for multi-statement transactions.
 *
 * Use when you need BEGIN / COMMIT / ROLLBACK.
 * ALWAYS call client.release() in a finally block.
 *
 * Example:
 *   const client = await getClient()
 *   try {
 *     await client.query('BEGIN')
 *     await client.query(...)
 *     await client.query('COMMIT')
 *   } catch {
 *     await client.query('ROLLBACK')
 *   } finally {
 *     client.release()
 *   }
 */
const getClient = () => pool.connect()

module.exports = { query, getClient, pool }