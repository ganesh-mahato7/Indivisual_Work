import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth }   from '../hooks/useAuth'
import { useSocket } from '../hooks/useSocket'
import api              from '../services/api'
import toast            from 'react-hot-toast'
import Sidebar          from '../components/Sidebar'
import ChatWindow       from '../components/ChatWindow'
import ContextMenu      from '../components/ContextMenu'
import CreateGroupModal from '../components/CreateGroupModal'
import GroupInfoPanel   from '../components/GroupInfoPanel'
import FriendsPanel     from '../components/FriendsPanel'
import SearchPanel      from '../components/SearchPanel'

export default function ChatPage() {
  const { user, logout } = useAuth()
  const { socket }       = useSocket()
  const navigate         = useNavigate()
  const location         = useLocation()

  /**
   * FIX: isMobile as state so it updates on window resize.
   * Previously computed once at render — never updated when resizing,
   * causing showSidebar to get stuck and conversations not opening.
   */
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768)
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth <= 768)
    window.addEventListener('resize', handler)
    return () => window.removeEventListener('resize', handler)
  }, [])

  const [conversations,   setConversations]   = useState([])
  const [activeConv,      setActiveConv]      = useState(null)
  const [messages,        setMessages]        = useState([])
  const [text,            setText]            = useState('')
  const [typingUsers,     setTypingUsers]     = useState({})
  const [onlineUsers,     setOnlineUsers]     = useState(new Set())
  const [searchQ,         setSearchQ]         = useState('')
  const [userSearchQ,     setUserSearchQ]     = useState('')
  const [userResults,     setUserResults]     = useState([])
  const [tab,             setTab]             = useState('chats')
  const [showSidebar,     setShowSidebar]     = useState(true)
  const [loadingMsgs,     setLoadingMsgs]     = useState(false)
  const [contextMenu,     setContextMenu]     = useState(null)
  const [showCreateGroup, setShowCreateGroup] = useState(false)
  const [showGroupInfo,   setShowGroupInfo]   = useState(false)
  const [showFriends,     setShowFriends]     = useState(false)
  const [showSearch,      setShowSearch]      = useState(false)
  const [theme,           setTheme]           = useState(
    localStorage.getItem('kk-theme') || 'dark'
  )
  const typingTimer = useRef(null)

  /**
   * FIX: Keep a ref to activeConv that's always current.
   * Socket event handlers close over the value of activeConv at the time
   * the useEffect ran — if activeConv changes later, the handlers still
   * see the old value (stale closure). Using a ref fixes this because
   * refs are mutable and always point to the latest value.
   *
   * This fixes:
   * - Typing indicator not showing (userTyping checked stale activeConv)
   * - newMessage not appending to current chat
   * - Online status not updating correctly
   */
  const activeConvRef = useRef(activeConv)
  useEffect(() => {
    activeConvRef.current = activeConv
  }, [activeConv])

  // ── Theme toggle ───────────────────────────────────
  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light'
    setTheme(next)
    localStorage.setItem('kk-theme', next)
    document.documentElement.setAttribute('data-theme', next)
  }

  // ── Handle nav state from profile page ────────────
  useEffect(() => {
    if (location.state?.openConv) {
      setActiveConv(location.state.openConv)
      if (isMobile) setShowSidebar(false)
      window.history.replaceState({}, '')
    }
  }, [location.state])

  // ── Load conversations ─────────────────────────────
  const loadConversations = useCallback(async () => {
    try {
      const { data } = await api.get('/conversations')
      setConversations(data)
    } catch {
      toast.error('Could not load conversations')
    }
  }, [])

  useEffect(() => { loadConversations() }, [loadConversations])

  // ── Load messages ──────────────────────────────────
  useEffect(() => {
    if (!activeConv) return
    setMessages([])
    setLoadingMsgs(true)
    api.get(`/messages/${activeConv.id}`)
      .then(({ data }) => setMessages(data))
      .catch(() => toast.error('Could not load messages'))
      .finally(() => setLoadingMsgs(false))
  }, [activeConv])

  // ── Mark seen ──────────────────────────────────────
  useEffect(() => {
    if (!socket || !activeConv || !messages.length) return
    const unread = messages
      .filter(m =>
        m.sender?.id !== user.id &&
        m.receipts?.some(r => r.user_id === user.id && r.status === 'delivered')
      )
      .map(m => m.id)
    if (unread.length)
      socket.emit('markSeen', { conversationId: activeConv.id, messageIds: unread })
  }, [messages, activeConv, socket, user.id])

  // ── Socket events ──────────────────────────────────
  useEffect(() => {
    if (!socket) return

    /**
     * FIX: All handlers now use activeConvRef.current instead of activeConv.
     * This ensures they always read the latest activeConv value, not the one
     * that was captured when this effect first ran.
     */
    socket.on('newMessage', msg => {
      if (msg.conversation_id === activeConvRef.current?.id) {
        setMessages(p =>
          p.some(m => m.id === msg.id) ? p : [...p, msg]
        )
      }
      setConversations(p => p.map(c =>
        c.id === msg.conversation_id
          ? { ...c, last_message: msg.content || '📎 Media', last_message_at: msg.created_at }
          : c
      ))
    })

    socket.on('userTyping', ({ userId, username, conversationId }) => {
      // FIX: use ref so we always compare against the current active conversation
      if (conversationId === activeConvRef.current?.id)
        setTypingUsers(p => ({ ...p, [userId]: username }))
    })

    socket.on('userStopTyping', ({ userId }) =>
      setTypingUsers(p => { const n = { ...p }; delete n[userId]; return n })
    )

    socket.on('messageSeen', ({ messageIds, userId }) =>
      setMessages(p => p.map(m =>
        messageIds.includes(m.id)
          ? {
              ...m,
              receipts: m.receipts?.map(r =>
                r.user_id === userId ? { ...r, status: 'seen' } : r
              ),
            }
          : m
      ))
    )

    socket.on('messageDeleted', ({ messageId }) =>
      setMessages(p => p.map(m =>
        m.id === messageId ? { ...m, is_deleted: true, content: null } : m
      ))
    )

    /**
     * FIX: userOnline/userOffline now also update conversations list so the
     * online dot in the sidebar reflects current status immediately.
     */
    socket.on('userOnline', ({ userId }) => {
      setOnlineUsers(p => new Set([...p, userId]))
      setConversations(p => p.map(c =>
        c.other_user_id === userId ? { ...c, other_online: true } : c
      ))
    })

    socket.on('userOffline', ({ userId }) => {
      setOnlineUsers(p => { const n = new Set(p); n.delete(userId); return n })
      setConversations(p => p.map(c =>
        c.other_user_id === userId ? { ...c, other_online: false } : c
      ))
    })

    socket.on('notification', ({ senderName, preview, conversationId }) => {
      if (conversationId !== activeConvRef.current?.id)
        toast(`💬 ${senderName}: ${preview}`, { icon: null })
    })

    socket.on('error', ({ message, code }) => {
      toast.error(message)
      if (code === 'EMAIL_NOT_VERIFIED') {
        // Could trigger a re-fetch of user to update is_verified state
      }
    })

    return () => socket.removeAllListeners()
  }, [socket]) // FIX: removed activeConv from deps — use ref instead

  // ── Send text message ──────────────────────────────
  const sendMessage = () => {
    if (!text.trim() || !activeConv || !socket) return
    if (!user.is_verified) {
      toast.error('Please verify your email first')
      return
    }
    socket.emit('sendMessage', {
      conversationId: activeConv.id,
      content: text.trim(),
    })
    setText('')
    if (typingTimer.current) {
      clearTimeout(typingTimer.current)
      socket.emit('stopTyping', { conversationId: activeConv.id })
    }
  }

  // ── Send media ─────────────────────────────────────
  const sendMedia = async (file) => {
    if (!activeConv) return
    if (!user.is_verified) {
      toast.error('Please verify your email first')
      return
    }
    const toastId = toast.loading('Uploading...')
    try {
      const fd = new FormData()
      fd.append('media', file)
      fd.append('conversationId', activeConv.id)
      const { data } = await api.post('/messages/media', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      socket?.emit('broadcastMedia', { conversationId: activeConv.id, message: data })
      setMessages(p => [...p, data])
      toast.success('File sent!', { id: toastId })
    } catch (err) {
      const msg = err.response?.data?.message || 'Upload failed'
      toast.error(msg, { id: toastId })
    }
  }

  const handleTyping = (e) => {
    setText(e.target.value)
    if (!socket || !activeConv) return
    socket.emit('typing', { conversationId: activeConv.id })
    clearTimeout(typingTimer.current)
    typingTimer.current = setTimeout(() =>
      socket.emit('stopTyping', { conversationId: activeConv.id }), 2000
    )
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  // ── Start conversation ─────────────────────────────
  const startConversation = async (targetUserId) => {
    if (!user.is_verified) {
      toast.error('Please verify your email first')
      return
    }
    try {
      const { data } = await api.post('/conversations', { targetUserId })
      await loadConversations()
      setActiveConv(data)
      setTab('chats')
      setUserSearchQ('')
      setUserResults([])
      if (isMobile) setShowSidebar(false)
    } catch (err) {
      const msg = err.response?.data?.message || 'Could not start conversation'
      toast.error(msg)
    }
  }

  // ── User search ────────────────────────────────────
  useEffect(() => {
    if (!userSearchQ.trim()) return setUserResults([])
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get(`/users/search?q=${userSearchQ}`)
        setUserResults(data)
      } catch {}
    }, 300)
    return () => clearTimeout(t)
  }, [userSearchQ])

  // ── Delete message ─────────────────────────────────
  const deleteMessage = async (msgId, forEveryone) => {
    try {
      await api.delete(`/messages/${msgId}`, {
        data: { deleteFor: forEveryone ? 'everyone' : 'me' },
      })
      if (forEveryone)
        socket?.emit('deleteMessage', { messageId: msgId, conversationId: activeConv.id })
      else
        setMessages(p => p.filter(m => m.id !== msgId))
    } catch {
      toast.error('Could not delete message')
    }
    setContextMenu(null)
  }

  // ── Jump to message (from search) ─────────────────
  const jumpToMessage = (msgId) => {
    const el = document.getElementById(`msg-${msgId}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.style.transition = 'background 0.4s'
      el.style.background = 'var(--accent-light)'
      setTimeout(() => { el.style.background = '' }, 1500)
    }
  }

  // ── Resend verification email ──────────────────────
  const resendVerification = async () => {
    try {
      await api.post('/auth/resend-verification', { email: user.email })
      toast.success('Verification email sent! Check your inbox.')
    } catch {
      toast.error('Could not send email. Try again later.')
    }
  }

  return (
    <div className="chat-layout" onClick={() => contextMenu && setContextMenu(null)}>

      {/* ── Email verification banner ── */}
      {user && !user.is_verified && (
        <div style={{
          position:       'fixed',
          top:             0, left: 0, right: 0,
          zIndex:          999,
          background:      'linear-gradient(135deg, #f59e0b, #d97706)',
          color:           '#fff',
          padding:         '10px 20px',
          display:         'flex',
          alignItems:      'center',
          justifyContent:  'center',
          gap:             '12px',
          fontSize:        '13px',
          fontWeight:       500,
          boxShadow:       '0 2px 8px rgba(0,0,0,0.3)',
        }}>
          <span>⚠️ Verify your email to start chatting</span>
          <button onClick={resendVerification} style={{
            background:   'rgba(255,255,255,0.25)',
            border:       '1px solid rgba(255,255,255,0.5)',
            borderRadius: '6px',
            padding:      '4px 14px',
            cursor:       'pointer',
            fontSize:     '12px',
            fontWeight:    600,
            color:         '#fff',
          }}>
            Resend email
          </button>
        </div>
      )}

      {/* Push content down when banner is showing */}
      <div style={{
        display:    'flex',
        flex:        1,
        overflow:    'hidden',
        marginTop:   user && !user.is_verified ? '41px' : '0',
        transition:  'margin-top 0.2s',
        height:      user && !user.is_verified ? 'calc(100vh - 41px)' : '100vh',
      }}>

        {/* ── Sidebar ── */}
        {(!isMobile || showSidebar) && (
          <Sidebar
            user={user}
            conversations={conversations}
            activeConv={activeConv}
            onSelectConv={conv => {
              setActiveConv(conv)
              setShowSearch(false)
              if (isMobile) setShowSidebar(false)
            }}
            tab={tab} onTabChange={setTab}
            searchQ={searchQ} onSearchQ={setSearchQ}
            userSearchQ={userSearchQ} onUserSearchQ={setUserSearchQ}
            userResults={userResults} onStartConv={startConversation}
            onlineUsers={onlineUsers}
            theme={theme} onToggleTheme={toggleTheme}
            onLogout={async () => { await logout(); navigate('/login') }}
            onCreateGroup={() => {
              if (!user.is_verified) {
                toast.error('Please verify your email first')
                return
              }
              setShowCreateGroup(true)
            }}
            onShowFriends={() => setShowFriends(true)}
          />
        )}

        {/* ── Chat window ── */}
        {(!isMobile || !showSidebar) && (
          <ChatWindow
            conv={activeConv}
            messages={messages}
            loadingMsgs={loadingMsgs}
            user={user}
            text={text}
            onTextChange={handleTyping}
            onKeyDown={handleKeyDown}
            onSend={sendMessage}
            onSendMedia={sendMedia}
            typingUsers={typingUsers}
            onlineUsers={onlineUsers}
            onContextMenu={(e, msg) =>
              setContextMenu({ x: e.clientX, y: e.clientY, message: msg })
            }
            isMobile={isMobile}
            onBack={() => setShowSidebar(true)}
            onShowGroupInfo={() => setShowGroupInfo(true)}
            onShowSearch={() => setShowSearch(true)}
            isVerified={user?.is_verified}
          />
        )}

        {/* ── Context menu ── */}
        {contextMenu && (
          <ContextMenu
            x={contextMenu.x} y={contextMenu.y}
            message={contextMenu.message}
            userId={user.id}
            onDeleteMe={() => deleteMessage(contextMenu.message.id, false)}
            onDeleteAll={() => deleteMessage(contextMenu.message.id, true)}
            onCopy={() => {
              navigator.clipboard.writeText(contextMenu.message.content || '')
              toast.success('Copied')
              setContextMenu(null)
            }}
            onClose={() => setContextMenu(null)}
          />
        )}

        {/* ── Create group modal ── */}
        {showCreateGroup && (
          <CreateGroupModal
            onClose={() => setShowCreateGroup(false)}
            onCreate={conv => {
              loadConversations()
              setActiveConv(conv)
              socket?.emit('joinRoom', { conversationId: conv.id })
              if (isMobile) setShowSidebar(false)
            }}
          />
        )}

        {/* ── Group info panel ── */}
        {showGroupInfo && activeConv?.is_group && (
          <GroupInfoPanel
            conv={activeConv}
            currentUser={user}
            onClose={() => setShowGroupInfo(false)}
            onUpdated={updated => {
              setActiveConv(prev => ({ ...prev, ...updated }))
              loadConversations()
            }}
            onLeft={() => {
              setShowGroupInfo(false)
              setActiveConv(null)
              loadConversations()
            }}
          />
        )}

        {/* ── Friends panel ── */}
        {showFriends && (
          <FriendsPanel
            onClose={() => setShowFriends(false)}
            onStartChat={(userId) => {
              if (!user.is_verified) {
                toast.error('Please verify your email first')
                return
              }
              startConversation(userId)
              setShowFriends(false)
            }}
          />
        )}

        {/* ── Search panel ── */}
        {showSearch && activeConv && (
          <SearchPanel
            conv={activeConv}
            onClose={() => setShowSearch(false)}
            onJumpTo={jumpToMessage}
          />
        )}
      </div>
    </div>
  )
}