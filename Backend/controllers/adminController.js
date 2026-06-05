const { query } = require('../database/db')

exports.getAllUsers = async (req, res) => {
  const page  = Math.max(1, parseInt(req.query.page)  || 1)
  const limit = Math.min(100, parseInt(req.query.limit) || 50)
  try {
    const { rows } = await query(
      `SELECT id, username, email, avatar_url, is_online, is_admin, is_banned, created_at,
              (SELECT COUNT(*) FROM messages WHERE sender_id = users.id) AS message_count
       FROM users ORDER BY created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, (page - 1) * limit]
    )
    const total = await query(`SELECT COUNT(*) FROM users`)
    res.json({ users: rows, total: parseInt(total.rows[0].count) })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

exports.toggleBan = async (req, res) => {
  const { id } = req.params
  if (id === req.user.id) return res.status(400).json({ message: 'Cannot ban yourself' })
  try {
    const { rows } = await query(
      `UPDATE users SET is_banned = NOT is_banned WHERE id = $1
       RETURNING id, username, is_banned`,
      [id]
    )
    if (!rows[0]) return res.status(404).json({ message: 'User not found' })
    res.json(rows[0])
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

exports.deleteUserMessage = async (req, res) => {
  try {
    await query(
      `UPDATE messages SET is_deleted = TRUE, content = NULL, media_url = NULL
       WHERE id = $1`,
      [req.params.id]
    )
    res.json({ message: 'Message removed by admin' })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}