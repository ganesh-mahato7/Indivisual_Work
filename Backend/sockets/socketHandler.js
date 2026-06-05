require('dotenv').config()
const jwt        = require('jsonwebtoken')
const { query }  = require('../database/db')

const onlineUsers = new Map()

module.exports = (io) => {

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token
    if (!token) return next(new Error('No token'))
    try {
      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET)
      const { rows } = await query(
        `SELECT id, username, avatar_url, is_banned FROM users WHERE id = $1`,
        [decoded.id]
      )
      if (!rows[0] || rows[0].is_banned) return next(new Error('Unauthorised'))
      socket.user = rows[0]
      next()
    } catch {
      next(new Error('Invalid token'))
    }
  })

  io.on('connection', async (socket) => {
    const userId = socket.user.id

    if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set())
    onlineUsers.get(userId).add(socket.id)

    if (onlineUsers.get(userId).size === 1) {
      await query(`UPDATE users SET is_online = TRUE WHERE id = $1`, [userId])
      socket.broadcast.emit('userOnline', { userId })
    }

    const { rows: memberships } = await query(
      `SELECT conversation_id FROM conversation_members WHERE user_id = $1`, [userId]
    )
    memberships.forEach(({ conversation_id }) => socket.join(conversation_id))

    // ── Send text message ──────────────────────────────
    socket.on('sendMessage', async ({ conversationId, content }) => {
      try {
        const { rows: m } = await query(
          `SELECT id FROM conversation_members WHERE user_id = $1 AND conversation_id = $2`,
          [userId, conversationId]
        )
        if (!m[0]) return
        if (!content?.trim()) return

        const { rows } = await query(
          `INSERT INTO messages (conversation_id, sender_id, content)
           VALUES ($1, $2, $3) RETURNING *`,
          [conversationId, userId, content.trim()]
        )
        const message = rows[0]

        const { rows: members } = await query(
          `SELECT user_id FROM conversation_members
           WHERE conversation_id = $1 AND user_id != $2`,
          [conversationId, userId]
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

        const payload = {
          ...message,
          sender: {
            id:         socket.user.id,
            username:   socket.user.username,
            avatar_url: socket.user.avatar_url,
          },
          receipts: [],
        }

        io.to(conversationId).emit('newMessage', payload)

        members.forEach(({ user_id }) => {
          const sids = onlineUsers.get(user_id)
          if (sids) {
            sids.forEach(sid => io.to(sid).emit('notification', {
              conversationId,
              senderId:   userId,
              senderName: socket.user.username,
              preview:    content.trim().slice(0, 60),
            }))
          }
        })
      } catch (err) {
        console.error('sendMessage error:', err.message)
      }
    })

    // ── Broadcast media message (sent via REST) ────────
    socket.on('broadcastMedia', ({ conversationId, message }) => {
      io.to(conversationId).emit('newMessage', message)
    })

    // ── Typing ─────────────────────────────────────────
    socket.on('typing', ({ conversationId }) => {
      socket.to(conversationId).emit('userTyping', {
        userId, username: socket.user.username, conversationId,
      })
    })
    socket.on('stopTyping', ({ conversationId }) => {
      socket.to(conversationId).emit('userStopTyping', { userId, conversationId })
    })

    // ── Mark seen ──────────────────────────────────────
    socket.on('markSeen', async ({ conversationId, messageIds }) => {
      if (!Array.isArray(messageIds) || !messageIds.length) return
      try {
        await query(
          `UPDATE message_receipts
           SET status = 'seen', seen_at = NOW()
           WHERE message_id = ANY($1::uuid[]) AND user_id = $2 AND status = 'delivered'`,
          [messageIds, userId]
        )
        socket.to(conversationId).emit('messageSeen', {
          messageIds, userId, seenAt: new Date(),
        })
      } catch (err) {
        console.error('markSeen error:', err.message)
      }
    })

    // ── Delete for everyone ────────────────────────────
    socket.on('deleteMessage', async ({ messageId, conversationId }) => {
      try {
        const { rows } = await query(
          `SELECT sender_id FROM messages WHERE id = $1`, [messageId]
        )
        if (!rows[0] || rows[0].sender_id !== userId) return
        await query(
          `UPDATE messages SET is_deleted = TRUE, content = NULL, media_url = NULL
           WHERE id = $1`,
          [messageId]
        )
        io.to(conversationId).emit('messageDeleted', { messageId, conversationId })
      } catch (err) {
        console.error('deleteMessage error:', err.message)
      }
    })

    // ── Join new room ──────────────────────────────────
    socket.on('joinRoom', ({ conversationId }) => socket.join(conversationId))

    // ── Disconnect ─────────────────────────────────────
    socket.on('disconnect', async () => {
      const sockets = onlineUsers.get(userId)
      if (sockets) {
        sockets.delete(socket.id)
        if (sockets.size === 0) {
          onlineUsers.delete(userId)
          await query(
            `UPDATE users SET is_online = FALSE, last_seen = NOW() WHERE id = $1`, [userId]
          )
          socket.broadcast.emit('userOffline', { userId, lastSeen: new Date() })
        }
      }
    })
  })
}