require('dotenv').config()
const jwt        = require('jsonwebtoken')
const { query }  = require('../database/db')
const { RateLimiterMemory } = require('rate-limiter-flexible')

/**
 * Track online users: userId → Set of socketIds
 * Using a Set allows one user to be connected from multiple tabs/devices.
 */
const onlineUsers = new Map()

/**
 * Message rate limiter — prevents spam.
 * Max 30 messages per 10 seconds per user.
 */
const messageLimiter = new RateLimiterMemory({
  points:   30,
  duration: 10,
})

/**
 * Typing rate limiter — less strict.
 * Max 20 typing events per 5 seconds per user.
 */
const typingLimiter = new RateLimiterMemory({
  points:   20,
  duration: 5,
})

module.exports = (io) => {

  /**
   * FIX: Expose io and onlineUsers on the app so conversationController
   * can emit 'groupCreated' to members when a group is created via REST.
   * This is set once when the socket module is initialized.
   */
  if (io.httpServer?.app) {
    io.httpServer.app.set('io', io)
    io.httpServer.app.set('onlineUsers', onlineUsers)
  }

  /**
   * Socket authentication middleware.
   */
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token
    if (!token) return next(new Error('No authentication token'))

    try {
      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET)
      const { rows } = await query(
        `SELECT id, username, avatar_url, is_banned, is_verified
         FROM users WHERE id = $1`,
        [decoded.id]
      )
      if (!rows[0])          return next(new Error('User not found'))
      if (rows[0].is_banned) return next(new Error('Account suspended'))

      socket.user = rows[0]
      next()
    } catch {
      next(new Error('Invalid or expired token'))
    }
  })

  io.on('connection', async (socket) => {
    const userId = socket.user.id

    // Track multiple tabs/devices per user
    if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set())
    onlineUsers.get(userId).add(socket.id)

    // Only broadcast online on first connection
    if (onlineUsers.get(userId).size === 1) {
      await query(`UPDATE users SET is_online = TRUE WHERE id = $1`, [userId])
      socket.broadcast.emit('userOnline', { userId })
    }

    // Auto-join all conversation rooms the user belongs to
    const { rows: memberships } = await query(
      `SELECT conversation_id FROM conversation_members WHERE user_id = $1`,
      [userId]
    )
    memberships.forEach(({ conversation_id }) => socket.join(conversation_id))

    // ── SEND TEXT MESSAGE ──────────────────────────────
    socket.on('sendMessage', async ({ conversationId, content }) => {
      try {
        await messageLimiter.consume(userId)
      } catch {
        socket.emit('error', { message: 'Sending too fast. Please slow down.' })
        return
      }

      if (!socket.user.is_verified) {
        socket.emit('error', {
          message: 'Please verify your email before sending messages.',
          code:    'EMAIL_NOT_VERIFIED',
        })
        return
      }

      try {
        const { rows: membership } = await query(
          `SELECT id FROM conversation_members
           WHERE user_id = $1 AND conversation_id = $2`,
          [userId, conversationId]
        )
        if (!membership[0]) return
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

    /**
     * Broadcast media message sent via REST API.
     */
    socket.on('broadcastMedia', async ({ conversationId, message }) => {
      try {
        const { rows: m } = await query(
          `SELECT id FROM conversation_members
           WHERE user_id = $1 AND conversation_id = $2`,
          [userId, conversationId]
        )
        if (!m[0]) return
        io.to(conversationId).emit('newMessage', message)
      } catch (err) {
        console.error('broadcastMedia error:', err.message)
      }
    })

    // ── TYPING INDICATORS ──────────────────────────────
    socket.on('typing', async ({ conversationId }) => {
      try {
        await typingLimiter.consume(userId)
        socket.to(conversationId).emit('userTyping', {
          userId,
          username: socket.user.username,
          conversationId,
        })
      } catch {
        // Silently drop — rate limit exceeded
      }
    })

    socket.on('stopTyping', ({ conversationId }) => {
      socket.to(conversationId).emit('userStopTyping', { userId, conversationId })
    })

    // ── MARK MESSAGES AS SEEN ──────────────────────────
    socket.on('markSeen', async ({ conversationId, messageIds }) => {
      if (!Array.isArray(messageIds) || !messageIds.length) return
      try {
        await query(
          `UPDATE message_receipts
           SET status = 'seen', seen_at = NOW()
           WHERE message_id = ANY($1::uuid[])
             AND user_id = $2
             AND status = 'delivered'`,
          [messageIds, userId]
        )
        socket.to(conversationId).emit('messageSeen', {
          messageIds, userId, seenAt: new Date(),
        })
      } catch (err) {
        console.error('markSeen error:', err.message)
      }
    })

    // ── DELETE MESSAGE FOR EVERYONE ────────────────────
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

    /**
     * JOIN ROOM — verified server-side before joining.
     */
    socket.on('joinRoom', async ({ conversationId }) => {
      try {
        const { rows } = await query(
          `SELECT id FROM conversation_members
           WHERE user_id = $1 AND conversation_id = $2`,
          [userId, conversationId]
        )
        if (rows[0]) socket.join(conversationId)
      } catch (err) {
        console.error('joinRoom error:', err.message)
      }
    })

    /**
     * FIX: GROUP CREATED — emitted by conversationController to all online members.
     * When received, this socket:
     *   1. Verifies the user is actually a member (security check)
     *   2. Joins the new Socket.IO room so they receive future messages
     *   3. Emits 'reloadConversations' back to this socket so the sidebar updates
     */
    socket.on('groupCreated', async ({ conversationId }) => {
      try {
        const { rows } = await query(
          `SELECT id FROM conversation_members
           WHERE user_id = $1 AND conversation_id = $2`,
          [userId, conversationId]
        )
        if (!rows[0]) return

        // Join the new room
        socket.join(conversationId)

        // Tell the frontend to reload its conversations list
        socket.emit('reloadConversations')
      } catch (err) {
        console.error('groupCreated error:', err.message)
      }
    })

    // ── DISCONNECT ─────────────────────────────────────
    socket.on('disconnect', async () => {
      const sockets = onlineUsers.get(userId)
      if (sockets) {
        sockets.delete(socket.id)
        if (sockets.size === 0) {
          onlineUsers.delete(userId)
          await query(
            `UPDATE users SET is_online = FALSE, last_seen = NOW() WHERE id = $1`,
            [userId]
          )
          socket.broadcast.emit('userOffline', { userId, lastSeen: new Date() })
        }
      }
    })
  })
}