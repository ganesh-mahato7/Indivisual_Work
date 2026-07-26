const { query, getClient } = require('../database/db')

/**
 * GET ALL CONVERSATIONS
 * Returns conversations with last message preview and unread count.
 */
exports.getConversations = async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT
         c.id, c.is_group, c.name, c.avatar_url, c.updated_at,
         m.content        AS last_message,
         m.created_at     AS last_message_at,
         m.sender_id      AS last_sender_id,
         (
           SELECT COUNT(*) FROM messages msg
           JOIN message_receipts mr ON mr.message_id = msg.id
           WHERE msg.conversation_id = c.id
             AND mr.user_id = $1
             AND mr.status  = 'delivered'
         ) AS unread_count,
         u2.id         AS other_user_id,
         u2.username   AS other_username,
         u2.avatar_url AS other_avatar,
         u2.is_online  AS other_online
       FROM conversations c
       JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = $1
       LEFT JOIN LATERAL (
         SELECT content, created_at, sender_id FROM messages
         WHERE conversation_id = c.id AND is_deleted = FALSE
         ORDER BY created_at DESC LIMIT 1
       ) m ON TRUE
       LEFT JOIN conversation_members cm2
         ON cm2.conversation_id = c.id AND cm2.user_id != $1 AND c.is_group = FALSE
       LEFT JOIN users u2 ON u2.id = cm2.user_id
       ORDER BY COALESCE(m.created_at, c.updated_at) DESC`,
      [req.user.id]
    )
    res.json(rows)
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * CREATE 1-ON-1 CONVERSATION
 */
exports.createConversation = async (req, res) => {
  if (!req.user.is_verified) {
    return res.status(403).json({
      message: 'Please verify your email before starting conversations.',
      code:    'EMAIL_NOT_VERIFIED',
    })
  }

  const { targetUserId } = req.body
  const client = await getClient()
  try {
    await client.query('BEGIN')

    const existing = await client.query(
      `SELECT c.id FROM conversations c
       JOIN conversation_members cm1 ON cm1.conversation_id = c.id AND cm1.user_id = $1
       JOIN conversation_members cm2 ON cm2.conversation_id = c.id AND cm2.user_id = $2
       WHERE c.is_group = FALSE`,
      [req.user.id, targetUserId]
    )
    if (existing.rows[0]) {
      await client.query('ROLLBACK')
      return res.json(existing.rows[0])
    }

    const { rows } = await client.query(
      `INSERT INTO conversations (is_group, created_by) VALUES (FALSE, $1) RETURNING *`,
      [req.user.id]
    )
    const conv = rows[0]

    for (const uid of [req.user.id, targetUserId]) {
      await client.query(
        `INSERT INTO conversation_members (conversation_id, user_id, role)
         VALUES ($1, $2, $3)`,
        [conv.id, uid, uid === req.user.id ? 'admin' : 'member']
      )
    }

    await client.query('COMMIT')
    res.status(201).json(conv)
  } catch (err) {
    await client.query('ROLLBACK')
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  } finally {
    client.release()
  }
}

/**
 * CREATE GROUP CONVERSATION
 * FIX: After creating the group, emit 'groupCreated' to all online members
 * so their sockets join the room and their sidebar refreshes immediately.
 */
exports.createGroup = async (req, res) => {
  if (!req.user.is_verified) {
    return res.status(403).json({
      message: 'Please verify your email before creating groups.',
      code:    'EMAIL_NOT_VERIFIED',
    })
  }

  const { name, memberIds } = req.body
  if (!name?.trim()) return res.status(400).json({ message: 'Group name is required' })

  const parsedMembers = (() => {
    try { return JSON.parse(memberIds || '[]') } catch { return [] }
  })()

  const avatarUrl = req.file?.path || null
  const client    = await getClient()

  try {
    await client.query('BEGIN')

    const { rows } = await client.query(
      `INSERT INTO conversations (is_group, name, avatar_url, created_by)
       VALUES (TRUE, $1, $2, $3) RETURNING *`,
      [name.trim(), avatarUrl, req.user.id]
    )
    const conv    = rows[0]
    const members = [...new Set([req.user.id, ...parsedMembers])]

    for (const uid of members) {
      await client.query(
        `INSERT INTO conversation_members (conversation_id, user_id, role)
         VALUES ($1, $2, $3)`,
        [conv.id, uid, uid === req.user.id ? 'admin' : 'member']
      )
    }

    await client.query('COMMIT')

    /**
     * FIX: Notify all members (except the creator) that a new group was created.
     * This triggers their socket to:
     *   1. Join the new room so they receive messages
     *   2. Reload their conversations list so the group appears in their sidebar
     *
     * We access the io instance attached to the app by the server setup.
     * The creator is handled in ChatPage.jsx via the onCreate callback.
     */
    const io       = req.app.get('io')
    const onlineUsers = req.app.get('onlineUsers')

    if (io && onlineUsers) {
      const otherMembers = members.filter(uid => uid !== req.user.id)
      otherMembers.forEach(memberId => {
        const sids = onlineUsers.get(memberId)
        if (sids) {
          sids.forEach(sid => {
            io.to(sid).emit('groupCreated', {
              conversationId: conv.id,
            })
          })
        }
      })
    }

    res.status(201).json(conv)
  } catch (err) {
    await client.query('ROLLBACK')
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  } finally {
    client.release()
  }
}

/**
 * GET GROUP MEMBERS
 */
exports.getGroupMembers = async (req, res) => {
  const { id } = req.params
  try {
    const { rows } = await query(
      `SELECT cm.user_id, cm.role, u.username, u.avatar_url, u.is_online
       FROM conversation_members cm
       JOIN users u ON u.id = cm.user_id
       WHERE cm.conversation_id = $1
       ORDER BY cm.role DESC, u.username ASC`,
      [id]
    )
    res.json(rows)
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * UPDATE GROUP — admin only
 */
exports.updateGroup = async (req, res) => {
  const { id }    = req.params
  const { name }  = req.body
  const avatarUrl = req.file?.path

  try {
    const { rows: m } = await query(
      `SELECT role FROM conversation_members
       WHERE conversation_id = $1 AND user_id = $2`,
      [id, req.user.id]
    )
    if (!m[0] || m[0].role !== 'admin') {
      return res.status(403).json({ message: 'Only group admins can update the group' })
    }

    const fields = []
    const values = []
    let idx = 1
    if (name?.trim())  { fields.push(`name = $${idx++}`);       values.push(name.trim()) }
    if (avatarUrl)     { fields.push(`avatar_url = $${idx++}`); values.push(avatarUrl) }
    if (!fields.length) return res.status(400).json({ message: 'Nothing to update' })

    values.push(id)
    const { rows } = await query(
      `UPDATE conversations SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    )
    res.json(rows[0])
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * ADD GROUP MEMBER — admin only
 */
exports.addGroupMember = async (req, res) => {
  const { id }     = req.params
  const { userId } = req.body
  try {
    const { rows: m } = await query(
      `SELECT role FROM conversation_members WHERE conversation_id=$1 AND user_id=$2`,
      [id, req.user.id]
    )
    if (!m[0] || m[0].role !== 'admin') {
      return res.status(403).json({ message: 'Only group admins can add members' })
    }
    await query(
      `INSERT INTO conversation_members (conversation_id, user_id, role)
       VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
      [id, userId]
    )
    res.json({ message: 'Member added' })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * REMOVE GROUP MEMBER — admin only
 */
exports.removeGroupMember = async (req, res) => {
  const { id, uid } = req.params
  try {
    const { rows: m } = await query(
      `SELECT role FROM conversation_members WHERE conversation_id=$1 AND user_id=$2`,
      [id, req.user.id]
    )
    if (!m[0] || m[0].role !== 'admin') {
      return res.status(403).json({ message: 'Only group admins can remove members' })
    }
    if (uid === req.user.id) {
      return res.status(400).json({ message: 'Use leave group instead' })
    }
    await query(
      `DELETE FROM conversation_members WHERE conversation_id=$1 AND user_id=$2`,
      [id, uid]
    )
    res.json({ message: 'Member removed' })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * LEAVE GROUP
 */
exports.leaveGroup = async (req, res) => {
  const { id } = req.params
  try {
    await query(
      `DELETE FROM conversation_members WHERE conversation_id=$1 AND user_id=$2`,
      [id, req.user.id]
    )
    res.json({ message: 'Left group' })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}