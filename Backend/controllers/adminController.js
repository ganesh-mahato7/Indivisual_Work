const { query } = require('../database/db')

/**
 * Log every admin action to the audit table.
 *
 * This creates an immutable record of:
 * - Which admin did it
 * - What they did
 * - Who/what was the target
 * - When it happened
 * - What IP address they came from
 *
 * If a breached account performs admin actions,
 * you can trace exactly what they did and when.
 */
const logAdminAction = async (adminId, action, targetType, targetId, details, ip) => {
  try {
    await query(
      `INSERT INTO admin_audit_log
         (admin_id, action, target_type, target_id, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [adminId, action, targetType, targetId, JSON.stringify(details), ip]
    )
  } catch (err) {
    // Never let logging failure break the actual operation
    console.error('Audit log failed:', err.message)
  }
}

/**
 * GET ALL USERS
 * Returns paginated user list with stats.
 * Only accessible by verified admins with correct secret.
 */
exports.getAllUsers = async (req, res) => {
  const page  = Math.max(1, parseInt(req.query.page)  || 1)
  const limit = Math.min(100, parseInt(req.query.limit) || 50)
  try {
    const { rows } = await query(
      `SELECT id, username, email, avatar_url,
              is_online, is_admin, is_banned, is_verified, created_at,
              (SELECT COUNT(*) FROM messages WHERE sender_id = users.id)
                AS message_count
       FROM users
       ORDER BY created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, (page - 1) * limit]
    )
    const total = await query(`SELECT COUNT(*) FROM users`)
    res.json({ users: rows, total: parseInt(total.rows[0].count) })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * TOGGLE BAN
 *
 * Security checks:
 * - Cannot ban yourself
 * - Cannot ban another admin (AND is_admin = FALSE)
 * - On ban: revokes ALL refresh tokens immediately
 *   (forces logout within seconds)
 * - Every action logged to audit table
 */
exports.toggleBan = async (req, res) => {
  const { id } = req.params

  if (id === req.user.id) {
    return res.status(400).json({ message: 'Cannot ban yourself' })
  }

  try {
    const { rows } = await query(
      `UPDATE users
       SET is_banned = NOT is_banned
       WHERE id = $1
         AND is_admin = FALSE
       RETURNING id, username, is_banned`,
      [id]
    )

    if (!rows[0]) {
      return res.status(404).json({
        message: 'User not found or is an admin — admins cannot be banned',
      })
    }

    // If banning: immediately revoke all sessions
    if (rows[0].is_banned) {
      await query(
        `UPDATE refresh_tokens
         SET revoked = TRUE, revoked_at = NOW()
         WHERE user_id = $1`,
        [id]
      )
    }

    // Log the action
    await logAdminAction(
      req.user.id,
      rows[0].is_banned ? 'BAN_USER' : 'UNBAN_USER',
      'user',
      id,
      { username: rows[0].username, is_banned: rows[0].is_banned },
      req.ip
    )

    res.json(rows[0])
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * DELETE USER MESSAGE
 * Soft-deletes — clears content but keeps record.
 * Logged to audit table.
 */
exports.deleteUserMessage = async (req, res) => {
  try {
    const { rows } = await query(
      `UPDATE messages
       SET is_deleted = TRUE, content = NULL, media_url = NULL
       WHERE id = $1
       RETURNING id, conversation_id, sender_id`,
      [req.params.id]
    )

    if (!rows[0]) {
      return res.status(404).json({ message: 'Message not found' })
    }

    // Log the action
    await logAdminAction(
      req.user.id,
      'DELETE_MESSAGE',
      'message',
      req.params.id,
      {
        conversation_id: rows[0].conversation_id,
        sender_id:       rows[0].sender_id,
      },
      req.ip
    )

    res.json({ message: 'Message removed by admin' })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * GET AUDIT LOG
 * Returns recent admin actions.
 * Only accessible by admins.
 */
exports.getAuditLog = async (req, res) => {
  const page  = Math.max(1, parseInt(req.query.page)  || 1)
  const limit = Math.min(100, parseInt(req.query.limit) || 50)
  try {
    const { rows } = await query(
      `SELECT
         al.id, al.action, al.target_type, al.target_id,
         al.details, al.ip_address, al.created_at,
         u.username AS admin_username,
         u.email    AS admin_email
       FROM admin_audit_log al
       LEFT JOIN users u ON u.id = al.admin_id
       ORDER BY al.created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, (page - 1) * limit]
    )
    const total = await query(`SELECT COUNT(*) FROM admin_audit_log`)
    res.json({ logs: rows, total: parseInt(total.rows[0].count) })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}