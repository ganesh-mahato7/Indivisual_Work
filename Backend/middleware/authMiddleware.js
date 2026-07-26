const jwt       = require('jsonwebtoken')
const { query } = require('../database/db')

/**
 * protect — verifies JWT access token on every protected route.
 *
 * Security checks:
 * 1. Authorization header exists and has correct format
 * 2. JWT structure is valid (3 parts)
 * 3. JWT signature verified against server secret
 * 4. User exists in DB
 * 5. User is not banned
 */
const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Not authorised — no token' })
  }

  const token = authHeader.split(' ')[1]

  // Validate JWT format before verifying
  if (token.split('.').length !== 3) {
    return res.status(401).json({ message: 'Invalid token format' })
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET)

    const { rows } = await query(
      `SELECT id, username, email, avatar_url,
              is_admin, is_banned, is_verified
       FROM users WHERE id = $1`,
      [decoded.id]
    )

    if (!rows[0])          return res.status(401).json({ message: 'User not found' })
    if (rows[0].is_banned) return res.status(403).json({ message: 'Account suspended' })

    req.user = rows[0]
    next()
  } catch {
    // Generic message — don't reveal why token failed
    return res.status(401).json({ message: 'Token invalid or expired' })
  }
}

/**
 * requireVerified — blocks unverified users from sensitive routes.
 * Email must be verified before sending messages or creating conversations.
 */
const requireVerified = (req, res, next) => {
  if (!req.user?.is_verified) {
    return res.status(403).json({
      message: 'Please verify your email address first',
      code:    'EMAIL_NOT_VERIFIED',
    })
  }
  next()
}

/**
 * adminOnly — requires BOTH:
 * 1. is_admin = TRUE in the database
 * 2. X-Admin-Secret header matching the server's ADMIN_SECRET env variable
 *
 * WHY TWO CHECKS:
 * If an attacker breaches the database and sets is_admin = TRUE,
 * they still cannot pass the secret header check because
 * ADMIN_SECRET lives only in the server's .env file —
 * not in the database at all.
 *
 * The attacker would need to:
 * - Breach the database (to set is_admin = TRUE)
 * - AND breach the server filesystem (to read .env)
 * - AND have a valid JWT for that account
 *
 * Three separate systems must be compromised simultaneously.
 *
 * HOW TO USE ON FRONTEND:
 * Send the secret in the X-Admin-Secret header with every admin request.
 * Store it in the frontend .env as VITE_ADMIN_SECRET.
 * Never log or expose it.
 */
const adminOnly = (req, res, next) => {
  // Check 1: is_admin flag in DB
  if (!req.user?.is_admin) {
    return res.status(403).json({ message: 'Admin access required' })
  }

  // Check 2: Admin secret header
  const adminSecret = req.headers['x-admin-secret']
  if (!adminSecret) {
    return res.status(403).json({ message: 'Admin credentials required' })
  }

  /**
   * Timing-safe comparison using crypto.timingSafeEqual.
   *
   * WHY: Normal string comparison (===) short-circuits —
   * it stops at the first mismatched character.
   * This creates a timing side-channel: an attacker can measure
   * response time to guess the secret one character at a time.
   *
   * timingSafeEqual always takes the same time regardless of
   * where the strings differ — timing attacks are impossible.
   */
  const crypto = require('crypto')
  const provided = Buffer.from(adminSecret)
  const expected = Buffer.from(process.env.ADMIN_SECRET || '')

  // Buffers must be same length for timingSafeEqual
  if (provided.length !== expected.length) {
    return res.status(403).json({ message: 'Invalid admin credentials' })
  }

  const isValid = crypto.timingSafeEqual(provided, expected)
  if (!isValid) {
    return res.status(403).json({ message: 'Invalid admin credentials' })
  }

  next()
}

module.exports = { protect, requireVerified, adminOnly }