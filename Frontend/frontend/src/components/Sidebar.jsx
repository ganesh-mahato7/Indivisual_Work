import { useNavigate } from 'react-router-dom'
import { BsMoonFill, BsSunFill, BsChatDotsFill } from 'react-icons/bs'
import { FiLogOut, FiUser, FiUsers, FiSearch, FiUserPlus } from 'react-icons/fi'
import { RiShieldUserLine } from 'react-icons/ri'
import { formatDate } from '../utils/formatDate'
import { useSignedUrl } from '../utils/mediaUtils'

export default function Sidebar({
  user, conversations, activeConv, onSelectConv,
  tab, onTabChange, searchQ, onSearchQ,
  userSearchQ, onUserSearchQ, userResults, onStartConv,
  onlineUsers, theme, onToggleTheme, onLogout,
  onCreateGroup, onShowFriends,
}) {
  const navigate = useNavigate()

  const getConvName   = c => c.is_group ? c.name : (c.other_username || 'Unknown')
  const getConvAvatar = c => c.is_group ? c.avatar_url : c.other_avatar
  const isOnline      = c => !c.is_group && (c.other_online || onlineUsers.has(c.other_user_id))

  const filtered = conversations.filter(c =>
    getConvName(c).toLowerCase().includes(searchQ.toLowerCase())
  )

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <span className="sidebar-title">
          <BsChatDotsFill color="var(--accent)" size={20} />
          Kura Kani
        </span>
        <div style={{ display: 'flex', gap: '2px' }}>
          <button className="icon-btn" title="Toggle theme" onClick={onToggleTheme}>
            {theme === 'light' ? <BsMoonFill size={15} /> : <BsSunFill size={15} />}
          </button>
          <button className="icon-btn" title="Friends" onClick={onShowFriends}>
            <FiUserPlus size={16} />
          </button>
          <button className="icon-btn" title="Profile"
            onClick={() => navigate(`/profile/${user.id}`)}>
            <FiUser size={16} />
          </button>
          <button className="icon-btn" title="Logout" onClick={onLogout}>
            <FiLogOut size={16} />
          </button>
        </div>
      </div>

      <div className="sidebar-tabs">
        <button className={`sidebar-tab ${tab === 'chats' ? 'active' : ''}`}
          onClick={() => onTabChange('chats')}>Chats</button>
        <button className={`sidebar-tab ${tab === 'contacts' ? 'active' : ''}`}
          onClick={() => onTabChange('contacts')}>New Chat</button>
        {user.is_admin && (
          <button className="sidebar-tab" onClick={() => navigate('/admin')}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
            <RiShieldUserLine size={13} /> Admin
          </button>
        )}
      </div>

      <div className="sidebar-new-group">
        <button className="btn btn-primary" onClick={onCreateGroup} style={{ gap: '8px' }}>
          <FiUsers size={15} /> New Group Chat
        </button>
      </div>

      <div className="sidebar-search">
        <div className="sidebar-search-wrap">
          <FiSearch size={14} className="sidebar-search-icon" />
          <input className="input"
            placeholder={tab === 'chats' ? 'Search conversations...' : 'Search users...'}
            value={tab === 'chats' ? searchQ : userSearchQ}
            onChange={e =>
              tab === 'chats' ? onSearchQ(e.target.value) : onUserSearchQ(e.target.value)
            }
          />
        </div>
      </div>

      <div className="sidebar-list">
        {tab === 'chats' && <>
          {filtered.map(conv => (
            <div key={conv.id}
              className={`sidebar-item ${activeConv?.id === conv.id ? 'active' : ''}`}
              onClick={() => onSelectConv(conv)}>
              <AvatarWithDot name={getConvName(conv)} src={getConvAvatar(conv)}
                online={isOnline(conv)} size="md" />
              <div className="sidebar-item-info">
                <div className="sidebar-item-top">
                  <span className="sidebar-item-name">
                    {conv.is_group && <span style={{ fontSize: '11px', marginRight: '4px', opacity: 0.7 }}>👥</span>}
                    {getConvName(conv)}
                  </span>
                  <span className="sidebar-item-time">
                    {conv.last_message_at ? formatDate(conv.last_message_at) : ''}
                  </span>
                </div>
                <div className="sidebar-item-bottom">
                  <span className="sidebar-item-preview">
                    {conv.last_message || 'No messages yet'}
                  </span>
                  {parseInt(conv.unread_count) > 0 && (
                    <span className="unread-badge">{conv.unread_count}</span>
                  )}
                </div>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="sidebar-empty">
              No conversations yet.{'\n'}Go to "New Chat" to start one.
            </div>
          )}
        </>}

        {tab === 'contacts' && <>
          {userResults.map(u => (
            <div key={u.id} className="sidebar-item" onClick={() => onStartConv(u.id)}>
              <AvatarWithDot name={u.username} src={u.avatar_url}
                online={u.is_online || onlineUsers.has(u.id)} size="md" />
              <div className="sidebar-item-info">
                <div className="sidebar-item-top">
                  <span className="sidebar-item-name">{u.username}</span>
                  <span style={{
                    fontSize: '11px',
                    color: u.is_online ? 'var(--online)' : 'var(--text-muted)',
                  }}>
                    {u.is_online ? '● Online' : '○ Offline'}
                  </span>
                </div>
              </div>
            </div>
          ))}
          {userSearchQ && !userResults.length && (
            <div className="sidebar-empty">No users found for "{userSearchQ}"</div>
          )}
          {!userSearchQ && (
            <div className="sidebar-empty">Type a name or email to find people</div>
          )}
        </>}
      </div>

      <div className="sidebar-me">
        <AvatarWithDot name={user.username} src={user.avatar_url} online size="sm" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="sidebar-me-name">{user.username}</div>
          <div className="sidebar-me-status">● Online</div>
        </div>
      </div>
    </aside>
  )
}



export function AvatarWithDot({ name, src, online, size = 'md' }) {
  /**
   * useSignedUrl handles both:
   * - Full HTTP URLs (returned as-is)
   * - Cloudinary public_ids (fetches signed URL)
   */
  const signedSrc = useSignedUrl(src)

  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      {signedSrc
        ? <img src={signedSrc} className={`avatar avatar-${size}`} alt=""
            onError={e => { e.target.style.display = 'none' }} />
        : <div className={`avatar avatar-${size}`} style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'var(--accent)', color: 'white', fontWeight: 600,
            fontSize: size === 'sm' ? '13px' : size === 'lg' ? '22px' : '16px',
          }}>
            {name?.[0]?.toUpperCase()}
          </div>
      }
      {online && (
        <div className="online-dot" style={{ position: 'absolute', bottom: 0, right: 0 }} />
      )}
    </div>
  )
}