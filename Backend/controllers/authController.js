require('dotenv').config()
const bcrypt   = require('bcryptjs')
const jwt      = require('jsonwebtoken')
const { validationResult } = require('express-validator')
const { query } = require('../database/db')
const { generateAccessToken, generateRefreshToken } = require('../utils/generateToken')

const COOKIE_OPTS = {
  httpOnly: true,
  secure:   process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge:   7 * 24 * 60 * 60 * 1000,
}

exports.register = async (req, res) => {
  const errors = validationResult(req)
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

  const { username, email, password } = req.body
  try {
    const exists = await query(
      `SELECT id FROM users WHERE email = $1 OR username = $2`,
      [email, username]
    )
    if (exists.rows.length > 0) {
      return res.status(400).json({ message: 'Email or username already taken' })
    }

    const passwordHash = await bcrypt.hash(password, 12)
    const { rows } = await query(
      `INSERT INTO users (username, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, username, email, avatar_url, is_admin`,
      [username, email, passwordHash]
    )
    const user = rows[0]
    const accessToken  = generateAccessToken(user.id)
    const refreshToken = generateRefreshToken(user.id)

    res.cookie('refreshToken', refreshToken, COOKIE_OPTS)
    res.status(201).json({ accessToken, user })
  } catch (err) {
    console.error('Register error:', err.message)
    res.status(500).json({ message: 'Server error' })
  }
}

exports.login = async (req, res) => {
  const errors = validationResult(req)
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

  const { email, password } = req.body
  try {
    const { rows } = await query(
      `SELECT id, username, email, password_hash, avatar_url, is_admin, is_banned
       FROM users WHERE email = $1`,
      [email]
    )
    const user = rows[0]
    if (!user)          return res.status(401).json({ message: 'Invalid credentials' })
    if (user.is_banned) return res.status(403).json({ message: 'Account suspended' })

    const isMatch = await bcrypt.compare(password, user.password_hash)
    if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' })

    await query(`UPDATE users SET is_online = TRUE WHERE id = $1`, [user.id])

    const accessToken  = generateAccessToken(user.id)
    const refreshToken = generateRefreshToken(user.id)

    res.cookie('refreshToken', refreshToken, COOKIE_OPTS)
    res.json({
      accessToken,
      user: {
        id: user.id, username: user.username, email: user.email,
        avatar_url: user.avatar_url, is_admin: user.is_admin,
      },
    })
  } catch (err) {
    console.error('Login error:', err.message)
    res.status(500).json({ message: 'Server error' })
  }
}

exports.refresh = (req, res) => {
  const token = req.cookies?.refreshToken
  if (!token) return res.status(401).json({ message: 'No refresh token' })
  try {
    const decoded     = jwt.verify(token, process.env.JWT_REFRESH_SECRET)
    const accessToken = generateAccessToken(decoded.id)
    res.json({ accessToken })
  } catch {
    res.clearCookie('refreshToken')
    res.status(401).json({ message: 'Refresh token invalid or expired' })
  }
}

exports.logout = async (req, res) => {
  try {
    const token = req.cookies?.refreshToken
    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET)
      await query(
        `UPDATE users SET is_online = FALSE, last_seen = NOW() WHERE id = $1`,
        [decoded.id]
      )
    }
  } catch {}
  res.clearCookie('refreshToken', COOKIE_OPTS)
  res.json({ message: 'Logged out' })
}