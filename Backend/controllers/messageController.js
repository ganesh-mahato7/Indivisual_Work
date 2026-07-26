const { query } = require('../database/db')
const { generateSignedUrl } = require('../config/cloudinary')

/**
 * Verify user is a conversation member.
 */
const assertMember = async (userId, conversationId) => {
  const { rows } = await query(
    `SELECT id FROM conversation_members
     WHERE user_id = $1 AND conversation_id = $2`,
    [userId, conversationId]
  )
  return rows.length > 0
}

/**
 * Attach signed media URL to a message.
 *
 * SECURITY FIX: Media files are stored as private on Cloudinary.
 * Raw URLs are not directly accessible.
 * We generate signed URLs on-the-fly when serving messages.
 * Signed URLs expire in 2 hours — enough for a chat session.
 *
 * If media_url is already a full HTTP URL (legacy or non-Cloudinary),
 * return it as-is.
 */
const attachSignedMedia = (message) => {
  if (!message?.media_url) return message
  if (message.media_url.startsWith('http')) {
    // Legacy URL — return as-is for backwards compatibility
    return message
  }
  return {
    ...message,
    media_url: generateSignedUrl(message.media_url, 7200), // 2 hour expiry
  }
}

/**
 * GET MESSAGES
 * Returns messages with signed media URLs.
 */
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
         m.id, m.conversation_id, m.content, m.media_url, m.media_type, m.media_name,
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

    // Attach signed URLs and sign sender avatars
    const messages = rows.reverse().map(msg => {
      const m = attachSignedMedia(msg)
      if (m.sender?.avatar_url && !m.sender.avatar_url.startsWith('http')) {
        m.sender = {
          ...m.sender,
          avatar_url: generateSignedUrl(m.sender.avatar_url),
        }
      }
      return m
    })

    res.json(messages)
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * SEND MEDIA MESSAGE
 * Stores Cloudinary public_id instead of URL.
 * FIX: Also stores original filename (media_name) and returns signed URL immediately.
 */
exports.sendMediaMessage = async (req, res) => {
  const { conversationId } = req.body

  if (!(await assertMember(req.user.id, conversationId))) {
    return res.status(403).json({ message: 'Access denied' })
  }

  if (!req.user.is_verified) {
    return res.status(403).json({
      message: 'Please verify your email before sending files.',
      code:    'EMAIL_NOT_VERIFIED',
    })
  }

  if (!req.file) return res.status(400).json({ message: 'No file uploaded' })

  try {
    /**
     * Determine media type from mimetype directly.
     * Do NOT rely on req.file.isImage — it can be unreliable.
     * Check the actual mimetype string.
     */
    const isImage   = req.file.mimetype?.startsWith('image/')
    const mediaType = isImage ? 'image' : 'document'
    const mediaUrl  = req.file.path

    // FIX: Preserve original filename so the receiver sees the real name
    const mediaName = req.file.originalname || null

    console.log('Upload — mimetype:', req.file.mimetype, '| mediaType:', mediaType, '| url:', mediaUrl, '| name:', mediaName)

    const { rows } = await query(
      `INSERT INTO messages (conversation_id, sender_id, media_url, media_type, media_name)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [conversationId, req.user.id, mediaUrl, mediaType, mediaName]
    )
    const message = rows[0]

    const { rows: members } = await query(
      `SELECT user_id FROM conversation_members
       WHERE conversation_id = $1 AND user_id != $2`,
      [conversationId, req.user.id]
    )

    if (members.length > 0) {
      const vals   = members.map((_, i) => `($${i*2+1}, $${i*2+2}, 'delivered')`).join(', ')
      const params = members.flatMap(m => [message.id, m.user_id])
      await query(
        `INSERT INTO message_receipts (message_id, user_id, status) VALUES ${vals}
         ON CONFLICT DO NOTHING`,
        params
      )
    }

    const { rows: full } = await query(
      `SELECT m.id, m.conversation_id, m.content, m.media_url, m.media_type, m.media_name,
              m.is_deleted, m.created_at,
         json_build_object(
           'id', u.id, 'username', u.username, 'avatar_url', u.avatar_url
         ) AS sender,
         '[]'::json AS receipts
       FROM messages m JOIN users u ON u.id = m.sender_id
       WHERE m.id = $1`,
      [message.id]
    )

    // FIX: Attach signed URL before returning so the receiver can open the file immediately
    const signed = attachSignedMedia(full[0])

    res.status(201).json(signed)
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
}

/**
 * DELETE MESSAGE
 */
exports.deleteMessage = async (req, res) => {
  const { id }        = req.params
  const { deleteFor } = req.body

  try {
    const { rows } = await query(`SELECT * FROM messages WHERE id = $1`, [id])
    const msg = rows[0]
    if (!msg) return res.status(404).json({ message: 'Message not found' })

    if (deleteFor === 'everyone') {
      if (msg.sender_id !== req.user.id) {
        return res.status(403).json({
          message: 'Can only delete your own messages for everyone',
        })
      }
      await query(
        `UPDATE messages
         SET is_deleted = TRUE, content = NULL, media_url = NULL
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

/**
 * SEARCH MESSAGES
 */
exports.searchMessages = async (req, res) => {
  const { q, conversationId } = req.query
  if (!q?.trim()) return res.status(400).json({ message: 'Query required' })

  try {
    if (!(await assertMember(req.user.id, conversationId))) {
      return res.status(403).json({ message: 'Access denied' })
    }

    const { rows } = await query(
      `SELECT
         m.id, m.content, m.media_url, m.media_type, m.media_name, m.created_at,
         json_build_object(
           'id', u.id, 'username', u.username, 'avatar_url', u.avatar_url
         ) AS sender,
         ts_headline('english', m.content, plainto_tsquery('english', $1),
           'MaxWords=15, MinWords=5') AS highlight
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
    res.json(rows.map(attachSignedMedia))
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
}