const { query } = require('../database/db')

exports.getProfile = async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT id, username, email, avatar_url, bio, is_online, last_seen, created_at
       FROM users WHERE id = $1 AND is_banned = FALSE`,
      [req.params.id]
    )
    if (!rows[0]) return res.status(404).json({ message: 'User not found' })
    res.json(rows[0])
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

exports.updateProfile = async (req, res) => {
  const { username, bio } = req.body
  const avatarUrl = req.file?.path

  const fields = []
  const values = []
  let idx = 1

  if (username)          { fields.push(`username = $${idx++}`);   values.push(username) }
  if (bio !== undefined) { fields.push(`bio = $${idx++}`);        values.push(bio) }
  if (avatarUrl)         { fields.push(`avatar_url = $${idx++}`); values.push(avatarUrl) }

  if (fields.length === 0) return res.status(400).json({ message: 'Nothing to update' })

  values.push(req.user.id)
  try {
    const { rows } = await query(
      `UPDATE users SET ${fields.join(', ')} WHERE id = $${idx}
       RETURNING id, username, email, avatar_url, bio`,
      values
    )
    res.json(rows[0])
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ message: 'Username already taken' })
    res.status(500).json({ message: 'Server error' })
  }
}

exports.searchUsers = async (req, res) => {
  const { q } = req.query
  if (!q?.trim()) return res.status(400).json({ message: 'Search query required' })
  try {
    const { rows } = await query(
      `SELECT id, username, avatar_url, is_online
       FROM users
       WHERE (username ILIKE $1 OR email ILIKE $1)
         AND is_banned = FALSE
         AND id != $2
       LIMIT 20`,
      [`%${q.trim()}%`, req.user.id]
    )
    res.json(rows)
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

exports.getFriends = async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT u.id, u.username, u.avatar_url, u.is_online, u.last_seen,
              f.status, f.id AS friendship_id
       FROM friendships f
       JOIN users u ON u.id = CASE
         WHEN f.requester_id = $1 THEN f.addressee_id
         ELSE f.requester_id
       END
       WHERE (f.requester_id = $1 OR f.addressee_id = $1)
         AND f.status = 'accepted'`,
      [req.user.id]
    )
    res.json(rows)
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

exports.getPendingRequests = async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT f.id AS friendship_id, f.created_at,
              u.id, u.username, u.avatar_url, u.is_online
       FROM friendships f
       JOIN users u ON u.id = f.requester_id
       WHERE f.addressee_id = $1 AND f.status = 'pending'
       ORDER BY f.created_at DESC`,
      [req.user.id]
    )
    res.json(rows)
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

exports.getSentRequests = async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT f.id AS friendship_id, f.status, f.created_at,
              u.id, u.username, u.avatar_url
       FROM friendships f
       JOIN users u ON u.id = f.addressee_id
       WHERE f.requester_id = $1
       ORDER BY f.created_at DESC`,
      [req.user.id]
    )
    res.json(rows)
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

exports.sendFriendRequest = async (req, res) => {
  const { addresseeId } = req.body
  if (addresseeId === req.user.id) {
    return res.status(400).json({ message: 'Cannot add yourself' })
  }
  try {
    const existing = await query(
      `SELECT id, status FROM friendships
       WHERE (requester_id = $1 AND addressee_id = $2)
          OR (requester_id = $2 AND addressee_id = $1)`,
      [req.user.id, addresseeId]
    )
    if (existing.rows.length > 0) {
      return res.status(400).json({ message: 'Friend request already exists' })
    }

    const { rows } = await query(
      `INSERT INTO friendships (requester_id, addressee_id)
       VALUES ($1, $2) RETURNING *`,
      [req.user.id, addresseeId]
    )
    res.status(201).json(rows[0])
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

exports.respondFriendRequest = async (req, res) => {
  const { status } = req.body
  const { id }     = req.params
  if (!['accepted', 'blocked'].includes(status)) {
    return res.status(400).json({ message: 'Invalid status' })
  }
  try {
    const { rows } = await query(
      `UPDATE friendships SET status = $1
       WHERE id = $2 AND addressee_id = $3
       RETURNING *`,
      [status, id, req.user.id]
    )
    if (!rows[0]) return res.status(404).json({ message: 'Request not found' })
    res.json(rows[0])
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

exports.removeFriend = async (req, res) => {
  const { id } = req.params
  try {
    await query(
      `DELETE FROM friendships
       WHERE id = $1
         AND (requester_id = $2 OR addressee_id = $2)`,
      [id, req.user.id]
    )
    res.json({ message: 'Friend removed' })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

exports.getFriendshipStatus = async (req, res) => {
  const { userId } = req.params
  try {
    const { rows } = await query(
      `SELECT id, status, requester_id, addressee_id FROM friendships
       WHERE (requester_id = $1 AND addressee_id = $2)
          OR (requester_id = $2 AND addressee_id = $1)`,
      [req.user.id, userId]
    )
    res.json(rows[0] || null)
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}