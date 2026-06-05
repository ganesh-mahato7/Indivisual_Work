const { query } = require('../database/db')

const assertMember = async (userId, conversationId) => {
  const { rows } = await query(
    `SELECT id FROM conversation_members
     WHERE user_id = $1 AND conversation_id = $2`,
    [userId, conversationId]
  )
  return rows.length > 0
}

exports.getMessages = async (req, res) => {
  const { conversationId } = req.params
  const page  = Math.max(1, parseInt(req.query.page)  || 1)
  const limit = Math.min(100, parseInt(req.query.limit) || 40)

  try {
    if (!(await assertMember(req.user.id, conversationId))) {
      return res.status(403).json({ message: 'Access denied' })
    }

    const { rows } = await query(
      `SELECT
         m.id, m.conversation_id, m.content, m.media_url, m.media_type,
         m.is_deleted, m.created_at,
         json_build_object(
           'id', u.id, 'username', u.username, 'avatar_url', u.avatar_url
         ) AS sender,
         COALESCE(
           json_agg(
             json_build_object(
               'user_id', mr.user_id, 'status', mr.status, 'seen_at', mr.seen_at
             )
           ) FILTER (WHERE mr.id IS NOT NULL), '[]'
         ) AS receipts
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       LEFT JOIN message_receipts mr ON mr.message_id = m.id
       WHERE m.conversation_id = $1
         AND NOT ($2::uuid = ANY(m.deleted_for))
       GROUP BY m.id, u.id
       ORDER BY m.created_at DESC
       LIMIT $3 OFFSET $4`,
      [conversationId, req.user.id, limit, (page - 1) * limit]
    )
    res.json(rows.reverse())
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
}

exports.sendMediaMessage = async (req, res) => {
  const { conversationId } = req.body

  if (!(await assertMember(req.user.id, conversationId))) {
    return res.status(403).json({ message: 'Access denied' })
  }

  if (!req.file) return res.status(400).json({ message: 'No file uploaded' })

  try {
    const mediaType = req.file.isImage ? 'image' : 'document'
    const { rows } = await query(
      `INSERT INTO messages (conversation_id, sender_id, media_url, media_type)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [conversationId, req.user.id, req.file.path, mediaType]
    )
    const message = rows[0]

    const { rows: members } = await query(
      `SELECT user_id FROM conversation_members
       WHERE conversation_id = $1 AND user_id != $2`,
      [conversationId, req.user.id]
    )

    if (members.length > 0) {
      const vals   = members.map((_, i) => `($${i * 2 + 1}, $${i * 2 + 2}, 'delivered')`).join(', ')
      const params = members.flatMap(m => [message.id, m.user_id])
      await query(
        `INSERT INTO message_receipts (message_id, user_id, status) VALUES ${vals}
         ON CONFLICT DO NOTHING`,
        params
      )
    }

    const { rows: full } = await query(
      `SELECT m.*, json_build_object(
         'id', u.id, 'username', u.username, 'avatar_url', u.avatar_url
       ) AS sender
       FROM messages m JOIN users u ON u.id = m.sender_id
       WHERE m.id = $1`,
      [message.id]
    )

    res.status(201).json(full[0])
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
}

exports.deleteMessage = async (req, res) => {
  const { id }        = req.params
  const { deleteFor } = req.body

  try {
    const { rows } = await query(`SELECT * FROM messages WHERE id = $1`, [id])
    const msg = rows[0]
    if (!msg) return res.status(404).json({ message: 'Message not found' })

    if (deleteFor === 'everyone') {
      if (msg.sender_id !== req.user.id) {
        return res.status(403).json({ message: 'Can only delete your own messages for everyone' })
      }
      await query(
        `UPDATE messages SET is_deleted = TRUE, content = NULL, media_url = NULL
         WHERE id = $1`,
        [id]
      )
    } else {
      await query(
        `UPDATE messages
         SET deleted_for = array_append(deleted_for, $1::uuid)
         WHERE id = $2 AND NOT ($1::uuid = ANY(deleted_for))`,
        [req.user.id, id]
      )
    }
    res.json({ message: 'Deleted', id, deleteFor })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}

exports.searchMessages = async (req, res) => {
  const { q, conversationId } = req.query
  if (!q?.trim()) return res.status(400).json({ message: 'Query required' })

  try {
    if (!(await assertMember(req.user.id, conversationId))) {
      return res.status(403).json({ message: 'Access denied' })
    }

    const { rows } = await query(
      `SELECT
         m.id, m.content, m.media_url, m.media_type, m.created_at,
         json_build_object(
           'id', u.id, 'username', u.username, 'avatar_url', u.avatar_url
         ) AS sender,
         ts_headline('english', m.content, plainto_tsquery('english', $1),
           'MaxWords=15, MinWords=5, ShortWord=2') AS highlight
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = $2
         AND m.is_deleted = FALSE
         AND NOT ($3::uuid = ANY(m.deleted_for))
         AND to_tsvector('english', coalesce(m.content, ''))
             @@ plainto_tsquery('english', $1)
       ORDER BY m.created_at DESC
       LIMIT 50`,
      [q.trim(), conversationId, req.user.id]
    )
    res.json(rows)
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
}