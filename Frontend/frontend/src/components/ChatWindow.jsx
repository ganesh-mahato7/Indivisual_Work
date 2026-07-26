import { useRef, useEffect, useState } from 'react'
import { IoSend } from 'react-icons/io5'
import { FiArrowLeft, FiInfo, FiPaperclip, FiSearch, FiX } from 'react-icons/fi'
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
  onShowGroupInfo, onShowSearch,
  isVerified,
}) {
  const endRef       = useRef(null)
  const inputRef     = useRef(null)
  const fileInputRef = useRef(null)

  /**
   * Preview state — when a file is selected, show full preview
   * overlaying the chat window with a back button.
   * { file, url, name, type, size }
   */
  const [preview,  setPreview]  = useState(null)
  const [sending,  setSending]  = useState(false)

  /**
 * Global keydown listener for the preview overlay.
 * When preview is open, Enter sends, Escape cancels.
 */
useEffect(() => {
  if (!preview) return
  const handler = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendFile()
    }
    if (e.key === 'Escape') {
      cancelPreview()
    }
  }
  window.addEventListener('keydown', handler)
  return () => window.removeEventListener('keydown', handler)
}, [preview, sending])

  // Scroll to latest message
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  /**
   * Handle file selection.
   * Shows full-screen preview overlay within the chat panel.
   */
  const handleFileChange = (e) => {
    const file = e.target.files[0]
    if (!file) return

    if (file.size > 10 * 1024 * 1024) {
      toast.error('File too large (max 10MB)')
      return
    }

    const isImage = file.type.startsWith('image/')
    const previewUrl = isImage ? URL.createObjectURL(file) : null

    setPreview({
      file,
      url:  previewUrl,
      name: file.name,
      size: file.size,
      type: isImage ? 'image' : 'document',
    })

    e.target.value = ''
  }

  /**
   * Cancel preview — revoke object URL to free memory.
   */
  const cancelPreview = () => {
    if (preview?.url) URL.revokeObjectURL(preview.url)
    setPreview(null)
  }

  /**
   * Send the previewed file.
   */
  const sendFile = async () => {
    if (!preview?.file || sending) return
    setSending(true)
    try {
      await onSendMedia(preview.file)
      cancelPreview()
    } catch {
      toast.error('Upload failed')
    } finally {
      setSending(false)
    }
  }

 /**
 * Handle Enter key.
 * - If file preview is showing: Enter sends the file
 * - Otherwise: Enter sends text (Shift+Enter = new line)
 */
const handleKeyDown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    if (preview) {
      sendFile()
    } else {
      onSend()
    }
  }
}

  /**
   * Format file size for display.
   */
  const formatSize = (bytes) => {
    if (bytes < 1024)        return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  const isOnline   = conv && !conv.is_group &&
    (conv.other_online || onlineUsers.has(conv.other_user_id))
  const typingList = Object.values(typingUsers)
  const convName   = conv?.is_group ? conv.name : (conv?.other_username || 'Unknown')
  const convAvatar = conv?.is_group ? conv.avatar_url : conv?.other_avatar

  // ── No conversation selected ────────────────────────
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
    <div className="chat-window" style={{ position: 'relative' }}>

      {/* ── Topbar ── */}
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
          <button className="icon-btn" onClick={onShowSearch} title="Search messages">
            <FiSearch size={18} />
          </button>
          {conv.is_group && (
            <button className="icon-btn" onClick={onShowGroupInfo} title="Group info">
              <FiInfo size={19} />
            </button>
          )}
        </div>
      </div>

      {/* ── Messages ── */}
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
            <div key={msg.id} id={`msg-${msg.id}`}>
              {showDate && (
                <div className="msg-date-divider">
                  <span>{formatDividerDate(msg.created_at)}</span>
                </div>
              )}
              <MessageBubble
                msg={msg}
                isOut={isOut}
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

      {/* ── Input area ── */}
      <div className="chat-input-area">
        {!isVerified ? (
          <div style={{
            background:     'var(--bg-tertiary)',
            border:         '1.5px solid var(--border)',
            borderRadius:   'var(--radius-lg)',
            padding:        '14px 18px',
            textAlign:      'center',
            color:          'var(--text-muted)',
            fontSize:       '13px',
            display:        'flex',
            alignItems:     'center',
            justifyContent: 'center',
            gap:            '8px',
          }}>
            🔒 Verify your email to send messages
          </div>
        ) : (
          <>
            <div className="chat-input-row">
              <button
                className="chat-input-btn"
                onClick={() => fileInputRef.current?.click()}
                title="Attach file (image, PDF, Word)"
              >
                <FiPaperclip size={18} />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,.doc,.docx"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
              
              <textarea
                ref={inputRef}
                className="chat-input"
                placeholder="Type a message..."
                value={text}
                rows={1}
                onChange={onTextChange}
                onKeyDown={handleKeyDown}
              />
              <button
                className="send-btn"
                onClick={onSend}
                disabled={!text.trim()}
                title="Send (Enter)"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2.5"
                  strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
              </button>
            </div>
            <div className="chat-input-hint">
              Enter to send · Shift+Enter for new line · 📎 for files
            </div>
          </>
        )}
      </div>

      {/*
        ── File preview overlay ──
        Covers the entire chat window (same tab, same page).
        Shows image preview or document info with a back button.
        User clicks Send to upload or ← Back to cancel.
      */}
      {preview && (
        <div style={{
          position:        'absolute',
          inset:           0,
          zIndex:          50,
          background:      'var(--bg-primary)',
          display:         'flex',
          flexDirection:   'column',
          animation:       'slideInRight 0.2s cubic-bezier(0.4,0,0.2,1)',
        }}>

          {/* Preview topbar */}
          <div style={{
            height:         'var(--topbar-height)',
            padding:        '0 16px',
            background:     'var(--bg-secondary)',
            borderBottom:   '1px solid var(--border)',
            display:        'flex',
            alignItems:     'center',
            justifyContent: 'space-between',
            flexShrink:     0,
          }}>
            {/* Back button */}
            <button
              onClick={cancelPreview}
              className="icon-btn"
              style={{ gap: '8px', display: 'flex', alignItems: 'center' }}
              title="Cancel"
            >
              <FiArrowLeft size={20} />
              <span style={{ fontSize: '14px', fontWeight: 500 }}>Back</span>
            </button>

            <span style={{ fontWeight: 600, fontSize: '15px', color: 'var(--text-primary)' }}>
              {preview.type === 'image' ? 'Send Image' : 'Send File'}
            </span>

            {/* Cancel X button */}
            <button onClick={cancelPreview} className="icon-btn" title="Cancel">
              <FiX size={20} />
            </button>
          </div>

          {/* Preview content area */}
          <div style={{
            flex:           1,
            display:        'flex',
            flexDirection:  'column',
            alignItems:     'center',
            justifyContent: 'center',
            padding:        '24px',
            gap:            '16px',
            overflow:       'auto',
          }}>

            {preview.type === 'image' ? (
              /* Image preview */
              <>
                <div style={{
                  maxWidth:     '100%',
                  maxHeight:    'calc(100vh - 280px)',
                  borderRadius: 'var(--radius-lg)',
                  overflow:     'hidden',
                  boxShadow:    'var(--shadow-lg)',
                  display:      'flex',
                  alignItems:   'center',
                  justifyContent: 'center',
                }}>
                  <img
                    src={preview.url}
                    alt="preview"
                    style={{
                      maxWidth:     '100%',
                      maxHeight:    'calc(100vh - 280px)',
                      objectFit:    'contain',
                      borderRadius: 'var(--radius-lg)',
                      display:      'block',
                    }}
                  />
                </div>

                {/* File info */}
                <div style={{ textAlign: 'center' }}>
                  <div style={{
                    fontSize:   '14px',
                    fontWeight: 500,
                    color:      'var(--text-primary)',
                    marginBottom: '4px',
                    maxWidth:   '300px',
                    overflow:   'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}>
                    {preview.name}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {formatSize(preview.size)}
                  </div>
                </div>
              </>
            ) : (
              /* Document preview */
              <div style={{
                background:   'var(--bg-secondary)',
                border:       '1px solid var(--border-strong)',
                borderRadius: 'var(--radius-xl)',
                padding:      '40px 48px',
                textAlign:    'center',
                maxWidth:     '320px',
                width:        '100%',
              }}>
                <div style={{ fontSize: '64px', marginBottom: '16px' }}>
                  {preview.name.endsWith('.pdf') ? '📕' : '📄'}
                </div>
                <div style={{
                  fontSize:     '15px',
                  fontWeight:   600,
                  color:        'var(--text-primary)',
                  marginBottom: '8px',
                  wordBreak:    'break-word',
                }}>
                  {preview.name}
                </div>
                <div style={{
                  fontSize:     '13px',
                  color:        'var(--text-muted)',
                  marginBottom: '4px',
                }}>
                  {preview.name.endsWith('.pdf') ? 'PDF Document'
                    : preview.name.endsWith('.doc') || preview.name.endsWith('.docx')
                      ? 'Word Document'
                      : 'Document'}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  {formatSize(preview.size)}
                </div>
              </div>
            )}
          </div>

          {/* Send button area */}
          <div style={{
            padding:      '16px 24px',
            background:   'var(--bg-secondary)',
            borderTop:    '1px solid var(--border)',
            display:      'flex',
            gap:          '12px',
            flexShrink:   0,
          }}>
            <button
              onClick={cancelPreview}
              className="btn btn-ghost"
              style={{ flex: 1 }}
            >
              Cancel
            </button>
            <button
              onClick={sendFile}
              className="btn btn-primary"
              disabled={sending}
              style={{ flex: 2, gap: '8px' }}
            >
              {sending ? (
                <><span className="spinner" /> Sending...</>
              ) : (
                <>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="2.5"
                    strokeLinecap="round" strokeLinejoin="round">
                    <line x1="22" y1="2" x2="11" y2="13" />
                    <polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                  Send {preview.type === 'image' ? 'Image' : 'File'}
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}