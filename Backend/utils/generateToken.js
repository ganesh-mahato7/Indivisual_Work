const jwt    = require('jsonwebtoken')
const crypto = require('crypto')

/**
 * Generate short-lived access token (15 minutes).
 * Stored in JS memory — never localStorage or cookies.
 */
const generateAccessToken = (userId) =>
  jwt.sign(
    { id: userId },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRES || '15m' }
  )

/**
 * Generate long-lived refresh token (7 days).
 * Sent as httpOnly cookie — JS cannot read it.
 * Hash stored in DB for revocation.
 */
const generateRefreshToken = (userId) =>
  jwt.sign(
    { id: userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES || '7d' }
  )

/**
 * Generate cryptographically secure random token.
 * Used for email verification and password reset.
 * 32 bytes = 64 hex chars — practically unguessable.
 */
const generateSecureToken = () =>
  crypto.randomBytes(32).toString('hex')

/**
 * Hash a token with SHA-256.
 * Used for refresh token storage in DB.
 * Raw token stays in cookie, hash stays in DB.
 */
const hashToken = (token) =>
  crypto.createHash('sha256').update(token).digest('hex')

/**
 * Apply PEPPER to password before bcrypt hashing.*/
const applyPepper = (password) => {
  const pepper = process.env.PEPPER
  if (!pepper) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('⚠️  WARNING: PEPPER not set in .env')
    }
    return password
  }
  return `${pepper}:${password}`
}

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  generateSecureToken,
  hashToken,
  applyPepper,
}