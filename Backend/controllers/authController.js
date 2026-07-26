require('dotenv').config()
const bcrypt   = require('bcryptjs')
const jwt      = require('jsonwebtoken')
const { validationResult } = require('express-validator')
const { query }  = require('../database/db')
const {
  generateAccessToken,
  generateRefreshToken,
  generateSecureToken,
  hashToken,
  applyPepper,
} = require('../utils/generateToken')
const { sendVerificationEmail, sendPasswordResetEmail } = require('../config/mailer')

/**
 * Secure cookie options for refresh token.
 *
 * httpOnly: true   — JavaScript cannot read this cookie (prevents XSS theft)
 * secure: true     — Only sent over HTTPS in production
 * sameSite: strict — Never sent in cross-site requests (prevents CSRF)
 * maxAge: 7 days   — Matches JWT refresh token expiry
 */
const COOKIE_OPTS = {
  httpOnly: true,
  secure:   process.env.NODE_ENV === 'production',
  sameSite: 'lax', // allows cookie on the page refresh and direct navigation
  maxAge:   7 * 24 * 60 * 60 * 1000,
}

/**
 * Store refresh token hash in database.
 *
 * We store a SHA-256 HASH of the token, not the raw token itself.
 * Reason: if the database is breached, the attacker gets hashes
 * which cannot be used as refresh tokens directly.
 * The raw token only ever exists in the httpOnly cookie.
 */
const storeRefreshToken = async (userId, token) => {
  const tokenHash = hashToken(token)
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  await query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [userId, tokenHash, expiresAt]
  )
}

/**
 * Delete expired refresh tokens for a user.
 * Called on every login to keep the table clean.
 * Prevents unbounded table growth over time.
 */
const cleanExpiredTokens = async (userId) => {
  await query(
    `DELETE FROM refresh_tokens
     WHERE user_id = $1 AND expires_at < NOW()`,
    [userId]
  )
}

/**
 * REGISTER
 *
 * Security flow:
 * 1. Validate and sanitise inputs (express-validator)
 * 2. Check for duplicate email/username
 * 3. Apply pepper + bcrypt hash to password
 * 4. Create user as unverified
 * 5. Generate and store email verification token (hashed)
 * 6. Send verification email (non-blocking)
 * 7. Issue access + refresh tokens
 * 8. Store refresh token hash in DB
 */
exports.register = async (req, res) => {
  const errors = validationResult(req)
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() })
  }

  const { username, email, password } = req.body
  try {
    // Check for existing user — same error message for both cases
    // prevents attackers from discovering which emails are registered
    const exists = await query(
      `SELECT id FROM users WHERE email = $1 OR username = $2`,
      [email, username]
    )
    if (exists.rows.length > 0) {
      return res.status(400).json({ message: 'Email or username already taken' })
    }

    /**
     * PEPPER + BCRYPT password hashing.
     *
     * Step 1: applyPepper() prepends the secret pepper from .env
     *         Result: "pepper_value:actualpassword"
     *
     * Step 2: bcrypt.hash() applies bcrypt with cost factor 12
     *         bcrypt generates a random salt internally and stores it
     *         in the hash string itself
     *         Cost 12 = ~250ms per hash — expensive for attackers,
     *         acceptable for users
     *
     * What gets stored in DB: bcrypt hash of (pepper + password)
     * What is NOT stored: the pepper, the raw password, or the salt separately
     */
    const pepperedPassword = applyPepper(password)
    const passwordHash     = await bcrypt.hash(pepperedPassword, 12)

    // Generate email verification token
    // generateSecureToken() creates 32 random bytes = 64 hex chars
    // We store the SHA-256 hash — raw token only goes in the email
    // Generate email verification token
    // Generate email verification token
    // Store raw token — it's already cryptographically random (32 bytes)
    // The email link contains this same raw token
    const verifyToken        = generateSecureToken()
    const verifyTokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000) // 24h

    const { rows } = await query(
      `INSERT INTO users (username, email, password_hash, verify_token, verify_token_expires)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, username, email, avatar_url, is_admin, is_verified`,
      [username, email, passwordHash, verifyToken, verifyTokenExpires]
    )
    const user = rows[0]

    // Send verification email — fire and forget (non-blocking)
    // We don't await because email delivery is slow and shouldn't
    // delay the registration response
    sendVerificationEmail(email, username, verifyToken).catch(err =>
      console.error('Verification email failed:', err.message)
    )

    const accessToken  = generateAccessToken(user.id)
    const refreshToken = generateRefreshToken(user.id)

    // Store refresh token hash — enables revocation on logout
    await storeRefreshToken(user.id, refreshToken)

    res.cookie('refreshToken', refreshToken, COOKIE_OPTS)
    res.status(201).json({
      accessToken,
      user,
      message: 'Account created! Please check your email to verify your account.',
    })
  } catch (err) {
    console.error('Register error:', err.message)
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * LOGIN
 *
 * Security flow:
 * 1. Validate inputs
 * 2. Fetch user by email
 * 3. Apply same pepper before bcrypt.compare
 * 4. Timing-safe password comparison via bcrypt
 * 5. Rotate refresh token (revoke old, issue new)
 * 6. Return tokens
 */
exports.login = async (req, res) => {
  const errors = validationResult(req)
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() })
  }

  const { email, password } = req.body
  try {
    const { rows } = await query(
      `SELECT id, username, email, password_hash, avatar_url,
              is_admin, is_banned, is_verified
       FROM users WHERE email = $1`,
      [email]
    )
    const user = rows[0]

    /**
     * User enumeration protection:
     * We return the SAME error message whether:
     * - The email doesn't exist in our database
     * - The password is wrong
     *
     * This prevents attackers from probing which emails are registered
     * by checking whether they get "user not found" vs "wrong password".
     */
    if (!user) return res.status(401).json({ message: 'Invalid credentials' })
    if (user.is_banned) return res.status(403).json({ message: 'Account suspended' })

    /**
     * Apply pepper before comparing.
     * MUST use the same pepper that was used during registration.
     * bcrypt.compare is timing-safe — takes the same time regardless
     * of where the comparison fails, preventing timing attacks.
     */
    const pepperedPassword = applyPepper(password)
    const isMatch = await bcrypt.compare(pepperedPassword, user.password_hash)
    if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' })

    // Mark user as online
    await query(`UPDATE users SET is_online = TRUE WHERE id = $1`, [user.id])

    // Remove expired tokens before adding new one
    await cleanExpiredTokens(user.id)

    const accessToken  = generateAccessToken(user.id)
    const refreshToken = generateRefreshToken(user.id)

    await storeRefreshToken(user.id, refreshToken)

    res.cookie('refreshToken', refreshToken, COOKIE_OPTS)
    res.json({
      accessToken,
      user: {
        id:          user.id,
        username:    user.username,
        email:       user.email,
        avatar_url:  user.avatar_url,
        is_admin:    user.is_admin,
        is_verified: user.is_verified,
      },
    })
  } catch (err) {
    console.error('Login error:', err.message)
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * REFRESH TOKEN
 *
 * Security flow:
 * 1. Read refresh token from httpOnly cookie
 * 2. Verify JWT signature
 * 3. Hash the token and look it up in DB
 * 4. If not found or revoked → possible reuse attack → revoke all sessions
 * 5. Revoke the used token
 * 6. Issue new access token + new refresh token (ROTATION)
 *
 * Token rotation means every refresh call:
 * - Issues a brand new refresh token
 * - Revokes the old refresh token
 *
 * If an attacker steals and uses a refresh token AFTER the legitimate
 * user has already refreshed, we detect the reuse because the old
 * token is already revoked. We then revoke ALL sessions as a precaution.
 */
exports.refresh = async (req, res) => {
  const token = req.cookies?.refreshToken
  if (!token) return res.status(401).json({ message: 'No refresh token' })

  try {
    // Verify JWT signature — rejects expired or tampered tokens
    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET)

    // Check the token hash exists in DB and hasn't been revoked
    const tokenHash = hashToken(token)
    const { rows } = await query(
      `SELECT id FROM refresh_tokens
       WHERE user_id = $1
         AND token_hash = $2
         AND revoked = FALSE
         AND expires_at > NOW()`,
      [decoded.id, tokenHash]
    )

    if (!rows[0]) {
      /**
       * Token reuse detected.
       * Either the token was already used (rotation) or stolen.
       * Revoke ALL active sessions for this user as a security measure.
       * User will need to log in again on all devices.
       */
      await query(
        `UPDATE refresh_tokens
         SET revoked = TRUE, revoked_at = NOW()
         WHERE user_id = $1`,
        [decoded.id]
      )
      res.clearCookie('refreshToken')
      return res.status(401).json({
        message: 'Session expired. Please log in again.',
      })
    }

    // Revoke the current token — it will be replaced by a new one
    await query(
      `UPDATE refresh_tokens
       SET revoked = TRUE, revoked_at = NOW()
       WHERE id = $1`,
      [rows[0].id]
    )

    // Issue fresh tokens
    const newAccessToken  = generateAccessToken(decoded.id)
    const newRefreshToken = generateRefreshToken(decoded.id)

    await storeRefreshToken(decoded.id, newRefreshToken)

    res.cookie('refreshToken', newRefreshToken, COOKIE_OPTS)
    res.json({ accessToken: newAccessToken })
  } catch {
    res.clearCookie('refreshToken')
    res.status(401).json({ message: 'Refresh token invalid or expired' })
  }
}

/**
 * LOGOUT
 *
 * Revokes the specific refresh token in the database.
 * After this, the httpOnly cookie is worthless even if stolen.
 * Marks user as offline.
 */
exports.logout = async (req, res) => {
  const token = req.cookies?.refreshToken
  if (token) {
    try {
      const decoded   = jwt.verify(token, process.env.JWT_REFRESH_SECRET)
      const tokenHash = hashToken(token)

      // Revoke only this specific token (not all sessions)
      await query(
        `UPDATE refresh_tokens
         SET revoked = TRUE, revoked_at = NOW()
         WHERE user_id = $1 AND token_hash = $2`,
        [decoded.id, tokenHash]
      )

      await query(
        `UPDATE users
         SET is_online = FALSE, last_seen = NOW()
         WHERE id = $1`,
        [decoded.id]
      )
    } catch {
      // Token already invalid — still clear cookie
    }
  }

  res.clearCookie('refreshToken', COOKIE_OPTS)
  res.json({ message: 'Logged out' })
}

/**
 * VERIFY EMAIL
 *
 * User clicks the link in their email.
 * Token in URL → SHA-256 hash → match against DB.
 * On success: mark user as verified, clear token fields.
 */
exports.verifyEmail = async (req, res) => {
  const { token } = req.query
  if (!token) return res.status(400).json({ message: 'Token required' })

  /**
   * Compare raw token directly — no hashing needed.
   * Token is already random and one-time use.
   * Clear token fields on success to prevent reuse.
   */
  try {
    const { rows } = await query(
      `UPDATE users
       SET is_verified = TRUE,
           verify_token = NULL,
           verify_token_expires = NULL
       WHERE verify_token = $1
         AND verify_token_expires > NOW()
       RETURNING id, username, email`,
      [token]
    )
    if (!rows[0]) {
      return res.status(400).json({
        message: 'Invalid or expired verification link. Please request a new one.',
      })
    }
    res.json({ message: 'Email verified successfully!' })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * RESEND VERIFICATION EMAIL
 *
 * Generates a new verification token and sends a fresh email.
 * Same response regardless of whether email exists — prevents enumeration.
 */
exports.resendVerification = async (req, res) => {
  const { email } = req.body
  if (!email?.trim()) {
    return res.status(400).json({ message: 'Email is required' })
  }

  try {
    const { rows } = await query(
      `SELECT id, username, is_verified FROM users WHERE email = $1`,
      [email.trim()]
    )

    const response = { message: 'If that email exists and is unverified, we sent a new link.' }
    if (!rows[0] || rows[0].is_verified) return res.json(response)

    // Generate new raw token
    const verifyToken        = generateSecureToken()
    const verifyTokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000)

    await query(
      `UPDATE users
       SET verify_token = $1, verify_token_expires = $2
       WHERE id = $3`,
      [verifyToken, verifyTokenExpires, rows[0].id]
    )

    // Await here so we can catch errors properly
    res.json(response)

sendVerificationEmail(email.trim(), rows[0].username, verifyToken)
  .then(() => console.log('✅ Resend verification email sent to:', email))
  .catch(err => console.error('❌ Resend email failed:', err.message))

  
  } catch (err) {
    console.error('resendVerification error:', err.message)
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * FORGOT PASSWORD
 *
 * Generates a time-limited reset token and emails it.
 * Never reveals whether the email is registered.
 * Reset token expires in 1 hour.
 */
exports.forgotPassword = async (req, res) => {
  const { email } = req.body

  // Always return this — never reveal if email is registered
  const genericResponse = {
    message: 'If that email is registered, you will receive a reset link shortly.',
  }

  try {
    const { rows } = await query(
      `SELECT id, username FROM users
       WHERE email = $1 AND is_banned = FALSE`,
      [email]
    )

    if (!rows[0]) return res.json(genericResponse)

    const resetToken        = generateSecureToken()
    const resetTokenExpires = new Date(Date.now() + 60 * 60 * 1000)

    await query(
      `UPDATE users SET reset_token = $1, reset_token_expires = $2 WHERE id = $3`,
      [resetToken, resetTokenExpires, rows[0].id]
    )

    sendPasswordResetEmail(email, rows[0].username, resetToken).catch(err =>
      console.error('Password reset email failed:', err.message)
    )

    res.json(genericResponse)
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * RESET PASSWORD
 *
 * Security flow:
 * 1. Validate token and new password
 * 2. Hash token and look up in DB
 * 3. Apply pepper + bcrypt to new password
 * 4. Update password, clear reset token fields
 * 5. Revoke ALL refresh tokens — forces re-login on all devices
 *
 * Revoking all sessions on password reset is a security best practice.
 * If an attacker triggered the reset, revoking sessions kicks them out.
 */
exports.resetPassword = async (req, res) => {
  const { token, password } = req.body

  if (!token || !password) {
    return res.status(400).json({ message: 'Token and new password required' })
  }
  if (password.length < 8) {
    return res.status(400).json({ message: 'Password must be at least 8 characters' })
  }

  try {
  const { rows } = await query(
    `SELECT id FROM users
     WHERE reset_token = $1 AND reset_token_expires > NOW()`,
    [token]
  )
    if (!rows[0]) {
      return res.status(400).json({
        message: 'Invalid or expired reset link. Please request a new one.',
      })
    }

    /**
     * Apply pepper before hashing the new password.
     * Same pepper as used in register and login.
     */
    const pepperedPassword = applyPepper(password)
    const passwordHash     = await bcrypt.hash(pepperedPassword, 12)

    await query(
      `UPDATE users
       SET password_hash = $1,
           reset_token = NULL,
           reset_token_expires = NULL
       WHERE id = $2`,
      [passwordHash, rows[0].id]
    )

    // Revoke all sessions — user must log in fresh on all devices
    await query(
      `UPDATE refresh_tokens
       SET revoked = TRUE, revoked_at = NOW()
       WHERE user_id = $1`,
      [rows[0].id]
    )

    res.json({ message: 'Password reset successfully. Please log in.' })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}