import { BsCheck, BsCheckAll } from 'react-icons/bs'
import { FiFile } from 'react-icons/fi'
import { formatTime } from '../utils/formatDate'
import { AvatarWithDot } from './Sidebar'

export default function MessageBubble({ msg, isOut, showSenderName, onContextMenu }) {
  const allSeen = msg.receipts?.length > 0 && msg.receipts.every(r => r.status === 'seen')

  return (
    <div className={`msg-row ${isOut ? 'out' : 'in'}`} onContextMenu={onContextMenu}>
      {!isOut && (
        <AvatarWithDot name={msg.sender?.username} src={msg.sender?.avatar_url} size="sm" />
      )}

      <div className={`msg-bubble ${isOut ? 'out' : 'in'} ${msg.is_deleted ? 'deleted' : ''}`}>
        {showSenderName && !isOut && (
          <div className="msg-sender">{msg.sender?.username}</div>
        )}

        {msg.is_deleted ? (
          <span style={{ fontSize: '13px' }}>Message deleted</span>
        ) : msg.media_url && msg.media_type === 'image' ? (
          <img src={msg.media_url} className="msg-image" alt="media"
            onError={e => { e.target.style.display = 'none' }} />
        ) : msg.media_url ? (
          <a href={msg.media_url} target="_blank" rel="noreferrer"
            style={{
              color: isOut ? 'rgba(255,255,255,0.9)' : 'var(--accent)',
              display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px',
              textDecoration: 'none',
            }}>
            <FiFile size={16} />
            <span>View file</span>
          </a>
        ) : (
          <span style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</span>
        )}

        <div className="msg-meta">
          <span className="msg-time">{formatTime(msg.created_at)}</span>
          {isOut && !msg.is_deleted && (
            <span className="msg-ticks">
              {allSeen
                ? <BsCheckAll size={14} color="rgba(255,255,255,0.9)" />
                : <BsCheck    size={14} color="rgba(255,255,255,0.6)" />
              }
            </span>
          )}
        </div>
      </div>
    </div>
  )
}