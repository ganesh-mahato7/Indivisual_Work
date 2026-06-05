import { useRef, useEffect } from 'react'
import { IoSend } from 'react-icons/io5'
import { FiArrowLeft, FiInfo, FiPaperclip } from 'react-icons/fi'
import { BsChatDots } from 'react-icons/bs'
import { formatDividerDate, isSameDay } from '../utils/formatDate'
import MessageBubble from './MessageBubble'
import { AvatarWithDot } from './Sidebar'
import toast from 'react-hot-toast'

export default function ChatWindow({
  conv, messages, loadingMsgs, user, text,
  onTextChange, onKeyDown, onSend, onSendMedia,
  typingUsers, onlineUsers,
  onContextMenu, isMobile, onBack,
  onShowGroupInfo,
}) {
  const endRef      = useRef(null)
  const inputRef    = useRef(null)
  const fileInputRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleFileChange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File too large (max 10MB)')
      return
    }
    await onSendMedia(file)
    e.target.value = ''
  }

  const isOnline   = conv && !conv.is_group &&
    (conv.other_online || onlineUsers.has(conv.other_user_id))
  const typingList = Object.values(typingUsers)
  const convName   = conv?.is_group ? conv.name : (conv?.other_username || 'Unknown')
  const convAvatar = conv?.is_group ? conv.avatar_url : conv?.other_avatar

  if (!conv) {
    return (
      <div className="chat-window">
        <div className="no-chat">
          <div className="no-chat-icon"><BsChatDots size={40} /></div>
          <h3>Welcome to Kura Kani</h3>
          <p>Select a conversation or search for someone to start chatting</p>
        </div>
      </div>
    )
  }

  return (
    <div className="chat-window">

      <div className="chat-topbar">
        <div className="chat-topbar-user">
          {isMobile && (
            <button onClick={onBack} className="icon-btn" style={{ marginRight: '4px' }}>
              <FiArrowLeft size={20} />
            </button>
          )}
          <AvatarWithDot name={convName} src={convAvatar} online={isOnline} size="md" />
          <div style={{ marginLeft: '10px' }}>
            <div className="chat-topbar-name">{convName}</div>
            <div className="chat-topbar-status">
              {typingList.length > 0
                ? `${typingList[0]} is typing...`
                : isOnline ? '● Online'
                  : conv.is_group ? 'Group chat' : '○ Offline'
              }
            </div>
          </div>
        </div>
        <div className="chat-topbar-actions">
          {conv.is_group && (
            <button className="icon-btn" onClick={onShowGroupInfo} title="Group info">
              <FiInfo size={19} />
            </button>
          )}
        </div>
      </div>

      <div className="chat-messages">
        {loadingMsgs && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '28px' }}>
            <span className="spinner" />
          </div>
        )}

        {!loadingMsgs && messages.length === 0 && (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', paddingTop: '60px',
            color: 'var(--text-muted)', gap: '10px',
          }}>
            <BsChatDots size={38} opacity={0.2} />
            <span style={{ fontSize: '13px' }}>No messages yet. Say hello! 👋</span>
          </div>
        )}

        {messages.map((msg, i) => {
          const isOut    = msg.sender?.id === user.id
          const prevMsg  = messages[i - 1]
          const showDate = !prevMsg || !isSameDay(prevMsg.created_at, msg.created_at)

          return (
            <div key={msg.id}>
              {showDate && (
                <div className="msg-date-divider">
                  <span>{formatDividerDate(msg.created_at)}</span>
                </div>
              )}
              <MessageBubble
                msg={msg} isOut={isOut}
                showSenderName={conv.is_group}
                onContextMenu={e => { e.preventDefault(); onContextMenu(e, msg) }}
              />
            </div>
          )
        })}

        {typingList.length > 0 && (
          <div className="typing-indicator">
            <div className="typing-dots"><span /><span /><span /></div>
            <span>{typingList[0]} is typing</span>
          </div>
        )}

        <div ref={endRef} />
      </div>

      <div className="chat-input-area">
        <div className="chat-input-row">
          <button className="chat-input-btn" onClick={() => fileInputRef.current?.click()}
            title="Attach file">
            <FiPaperclip size={18} />
          </button>
          <input ref={fileInputRef} type="file"
            accept="image/*,.pdf,.doc,.docx"
            onChange={handleFileChange} style={{ display: 'none' }} />
          <textarea ref={inputRef} className="chat-input"
            placeholder="Type a message..."
            value={text} rows={1}
            onChange={onTextChange} onKeyDown={onKeyDown} />
          <button className="send-btn" onClick={onSend}
            disabled={!text.trim()} title="Send (Enter)">
            <IoSend size={17} />
          </button>
        </div>
        <div className="chat-input-hint">
          Enter to send · Shift+Enter for new line · 
        </div>
      </div>
    </div>
  )
}