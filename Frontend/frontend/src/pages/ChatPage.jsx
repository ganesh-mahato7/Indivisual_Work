import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth }     from '../context/AuthContext'
import { useSocket }   from '../context/SocketContext'
import api             from '../services/api'
import toast           from 'react-hot-toast'
import Sidebar         from '../components/Sidebar'
import ChatWindow      from '../components/ChatWindow'
import ContextMenu     from '../components/ContextMenu'
import CreateGroupModal from '../components/CreateGroupModal'
import GroupInfoPanel   from '../components/GroupInfoPanel'
import FriendsPanel     from '../components/FriendsPanel'

export default function ChatPage() {
  const { user, logout } = useAuth()
  const { socket }       = useSocket()
  const navigate         = useNavigate()
  const location         = useLocation()
  const isMobile         = window.innerWidth <= 768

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
  const [theme,           setTheme]           = useState(
    localStorage.getItem('kk-theme') || 'dark'
  )
  const typingTimer = useRef(null)

  // ── Theme ──────────────────────────────────────────────
  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light'
    setTheme(next)
    localStorage.setItem('kk-theme', next)
    document.documentElement.setAttribute('data-theme', next)
  }

  // ── Handle navigation state (from profile page) ────────
  useEffect(() => {
    if (location.state?.openConv) {
      setActiveConv(location.state.openConv)
      if (isMobile) setShowSidebar(false)
      window.history.replaceState({}, '')
    }
  }, [location.state])

  // ── Load conversations ─────────────────────────────────
  const loadConversations = useCallback(async () => {
    try {
      const { data } = await api.get('/conversations')
      setConversations(data)
    } catch {
      toast.error('Could not load conversations')
    }
  }, [])

  useEffect(() => { loadConversations() }, [loadConversations])

  // ── Load messages ──────────────────────────────────────
  useEffect(() => {
    if (!activeConv) return
    setMessages([])
    setLoadingMsgs(true)
    api.get(`/messages/${activeConv.id}`)
      .then(({ data }) => setMessages(data))
      .catch(() => toast.error('Could not load messages'))
      .finally(() => setLoadingMsgs(false))
  }, [activeConv])

  // ── Mark seen ──────────────────────────────────────────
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

  // ── Socket events ──────────────────────────────────────
  useEffect(() => {
    if (!socket) return

    socket.on('newMessage', msg => {
      if (msg.conversation_id === activeConv?.id)
        setMessages(p => [...p, msg])
      setConversations(p => p.map(c =>
        c.id === msg.conversation_id
          ? { ...c, last_message: msg.content || '📎 Media', last_message_at: msg.created_at }
          : c
      ))
    })

    socket.on('userTyping', ({ userId, username, conversationId }) => {
      if (conversationId === activeConv?.id)
        setTypingUsers(p => ({ ...p, [userId]: username }))
    })

    socket.on('userStopTyping', ({ userId }) =>
      setTypingUsers(p => { const n = { ...p }; delete n[userId]; return n })
    )

    socket.on('messageSeen', ({ messageIds, userId }) =>
      setMessages(p => p.map(m =>
        messageIds.includes(m.id)
          ? { ...m, receipts: m.receipts?.map(r => r.user_id === userId ? { ...r, status: 'seen' } : r) }
          : m
      ))
    )

    socket.on('messageDeleted', ({ messageId }) =>
      setMessages(p => p.map(m =>
        m.id === messageId ? { ...m, is_deleted: true, content: null } : m
      ))
    )

    socket.on('userOnline',  ({ userId }) =>
      setOnlineUsers(p => new Set([...p, userId]))
    )
    socket.on('userOffline', ({ userId }) =>
      setOnlineUsers(p => { const n = new Set(p); n.delete(userId); return n })
    )

    socket.on('notification', ({ senderName, preview, conversationId }) => {
      if (conversationId !== activeConv?.id)
        toast(`💬 ${senderName}: ${preview}`, { icon: null })
    })

    return () => socket.removeAllListeners()
  }, [socket, activeConv])

  // ── Send text message ──────────────────────────────────
  const sendMessage = () => {
    if (!text.trim() || !activeConv || !socket) return
    socket.emit('sendMessage', { conversationId: activeConv.id, content: text.trim() })
    setText('')
    if (typingTimer.current) {
      clearTimeout(typingTimer.current)
      socket.emit('stopTyping', { conversationId: activeConv.id })
    }
  }

  // ── Send media message ─────────────────────────────────
  const sendMedia = async (file) => {
    if (!activeConv) return
    try {
      const fd = new FormData()
      fd.append('media', file)
      fd.append('conversationId', activeConv.id)
      const { data } = await api.post('/messages/media', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      socket.emit('broadcastMedia', { conversationId: activeConv.id, message: data })
      setMessages(p => [...p, data])
    } catch (err) {
      toast.error(err.response?.data?.message || 'Upload failed')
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

  // ── Start conversation ─────────────────────────────────
  const startConversation = async (targetUserId) => {
    try {
      const { data } = await api.post('/conversations', { targetUserId })
      await loadConversations()
      setActiveConv(data)
      setTab('chats')
      setUserSearchQ('')
      setUserResults([])
      if (isMobile) setShowSidebar(false)
    } catch {
      toast.error('Could not start conversation')
    }
  }

  // ── User search ────────────────────────────────────────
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

  // ── Delete message ─────────────────────────────────────
  const deleteMessage = async (msgId, forEveryone) => {
    try {
      await api.delete(`/messages/${msgId}`, {
        data: { deleteFor: forEveryone ? 'everyone' : 'me' },
      })
      if (forEveryone)
        socket.emit('deleteMessage', { messageId: msgId, conversationId: activeConv.id })
      else
        setMessages(p => p.filter(m => m.id !== msgId))
    } catch {
      toast.error('Could not delete message')
    }
    setContextMenu(null)
  }

  return (
    <div className="chat-layout" onClick={() => contextMenu && setContextMenu(null)}>

      {(!isMobile || showSidebar) && (
        <Sidebar
          user={user}
          conversations={conversations}
          activeConv={activeConv}
          onSelectConv={conv => {
            setActiveConv(conv)
            if (isMobile) setShowSidebar(false)
          }}
          tab={tab} onTabChange={setTab}
          searchQ={searchQ} onSearchQ={setSearchQ}
          userSearchQ={userSearchQ} onUserSearchQ={setUserSearchQ}
          userResults={userResults} onStartConv={startConversation}
          onlineUsers={onlineUsers}
          theme={theme} onToggleTheme={toggleTheme}
          onLogout={async () => { await logout(); navigate('/login') }}
          onCreateGroup={() => setShowCreateGroup(true)}
          onShowFriends={() => setShowFriends(true)}
        />
      )}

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
        />
      )}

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

      {showFriends && (
        <FriendsPanel
          onClose={() => setShowFriends(false)}
          onStartChat={startConversation}
        />
      )}
    </div>
  )
}