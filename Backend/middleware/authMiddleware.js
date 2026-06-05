const jwt = require('jsonwebtoken')
const { query } = require('../database/db')

const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Not authorised — no token' })
  }
  const token = authHeader.split(' ')[1]
  try {
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET)
    const { rows } = await query(
      `SELECT id, username, email, avatar_url, is_admin, is_banned
       FROM users WHERE id = $1`,
      [decoded.id]
    )
    if (!rows[0])          return res.status(401).json({ message: 'User not found' })
    if (rows[0].is_banned) return res.status(403).json({ message: 'Account suspended' })
    req.user = rows[0]
    next()
  } catch {
    return res.status(401).json({ message: 'Token invalid or expired' })
  }
}

const adminOnly = (req, res, next) => {
  if (req.user?.is_admin) return next()
  return res.status(403).json({ message: 'Admin access required' })
}

module.exports = { protect, adminOnly }