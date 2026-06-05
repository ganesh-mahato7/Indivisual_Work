import { useState, useEffect } from 'react'
import { FiX, FiSearch, FiUserCheck, FiUserMinus, FiMessageCircle, FiClock } from 'react-icons/fi'
import { AvatarWithDot } from './Sidebar'
import api from '../services/api'
import toast from 'react-hot-toast'

export default function FriendsPanel({ onClose, onStartChat }) {
  const [tab,      setTab]      = useState('friends')
  const [friends,  setFriends]  = useState([])
  const [pending,  setPending]  = useState([])
  const [sent,     setSent]     = useState([])
  const [searchQ,  setSearchQ]  = useState('')
  const [results,  setResults]  = useState([])
  const [loading,  setLoading]  = useState(true)

  const load = async () => {
    setLoading(true)
    try {
      const [f, p, s] = await Promise.all([
        api.get('/users/friends'),
        api.get('/users/friends/pending'),
        api.get('/users/friends/sent'),
      ])
      setFriends(f.data)
      setPending(p.data)
      setSent(s.data)
    } catch {
      toast.error('Could not load friends')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  useEffect(() => {
    if (!searchQ.trim()) return setResults([])
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get(`/users/search?q=${searchQ}`)
        setResults(data)
      } catch {}
    }, 300)
    return () => clearTimeout(t)
  }, [searchQ])

  const sendRequest = async (addresseeId) => {
    try {
      await api.post('/users/friends/request', { addresseeId })
      toast.success('Friend request sent!')
      load()
      setSearchQ('')
      setResults([])
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed')
    }
  }

  const respond = async (friendshipId, status) => {
    try {
      await api.put(`/users/friends/${friendshipId}/respond`, { status })
      toast.success(status === 'accepted' ? 'Friend request accepted!' : 'Request declined')
      load()
    } catch {
      toast.error('Failed')
    }
  }

  const removeFriend = async (friendshipId) => {
    if (!window.confirm('Remove this friend?')) return
    try {
      await api.delete(`/users/friends/${friendshipId}`)
      toast.success('Friend removed')
      load()
    } catch {
      toast.error('Failed')
    }
  }

  const tabs = [
    { key: 'friends', label: 'Friends',  count: friends.length  },
    { key: 'pending', label: 'Requests', count: pending.length  },
    { key: 'sent',    label: 'Sent',     count: sent.length     },
    { key: 'add',     label: 'Add',      count: null            },
  ]

  return (
    <>
      <div className="modal-backdrop" onClick={onClose} />
      <div className="modal-box" style={{ maxWidth: '460px' }}>

        <div className="modal-header">
          <div className="modal-title">
            <FiUserCheck size={18} color="var(--accent)" />
            Friends
          </div>
          <button className="modal-close" onClick={onClose}><FiX size={18} /></button>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border)' }}>
          {tabs.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)} style={{
              flex: 1, padding: '10px 4px', background: 'none', border: 'none',
              cursor: 'pointer', fontFamily: 'var(--font)',
              borderBottom: `2px solid ${tab === t.key ? 'var(--accent)' : 'transparent'}`,
              color: tab === t.key ? 'var(--accent)' : 'var(--text-secondary)',
              fontSize: '12px', fontWeight: 500, transition: 'all 0.15s',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px',
            }}>
              {t.label}
              {t.count > 0 && (
                <span style={{
                  background: tab === t.key ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: tab === t.key ? 'white' : 'var(--text-muted)',
                  borderRadius: 'var(--radius-full)', fontSize: '10px',
                  padding: '1px 6px', fontWeight: 700,
                }}>
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div style={{ overflowY: 'auto', flex: 1, maxHeight: '420px' }}>

          {loading ? (
            <div style={{ padding: '32px', display: 'flex', justifyContent: 'center' }}>
              <span className="spinner" />
            </div>
          ) : <>

            {/* Friends tab */}
            {tab === 'friends' && (
              friends.length === 0
                ? <EmptyState text="No friends yet. Use the Add tab to find people." />
                : friends.map(f => (
                    <div key={f.id} style={{
                      display: 'flex', alignItems: 'center', gap: '12px',
                      padding: '11px 16px', borderBottom: '1px solid var(--border)',
                    }}>
                      <AvatarWithDot name={f.username} src={f.avatar_url}
                        online={f.is_online} size="md" />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500, fontSize: '14px' }}>{f.username}</div>
                        <div style={{ fontSize: '12px', color: f.is_online ? 'var(--online)' : 'var(--text-muted)' }}>
                          {f.is_online ? '● Online' : '○ Offline'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button className="icon-btn" title="Message"
                          onClick={() => { onStartChat(f.id); onClose() }}>
                          <FiMessageCircle size={16} />
                        </button>
                        <button className="icon-btn" title="Remove friend"
                          style={{ color: 'var(--danger)' }}
                          onClick={() => removeFriend(f.friendship_id)}>
                          <FiUserMinus size={15} />
                        </button>
                      </div>
                    </div>
                  ))
            )}

            {/* Pending requests tab */}
            {tab === 'pending' && (
              pending.length === 0
                ? <EmptyState text="No pending friend requests." />
                : pending.map(f => (
                    <div key={f.friendship_id} style={{
                      display: 'flex', alignItems: 'center', gap: '12px',
                      padding: '11px 16px', borderBottom: '1px solid var(--border)',
                    }}>
                      <AvatarWithDot name={f.username} src={f.avatar_url}
                        online={f.is_online} size="md" />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500, fontSize: '14px' }}>{f.username}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          Wants to be friends
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button className="btn btn-primary"
                          style={{ fontSize: '12px', padding: '5px 12px' }}
                          onClick={() => respond(f.friendship_id, 'accepted')}>
                          Accept
                        </button>
                        <button className="btn btn-ghost"
                          style={{ fontSize: '12px', padding: '5px 12px' }}
                          onClick={() => respond(f.friendship_id, 'blocked')}>
                          Decline
                        </button>
                      </div>
                    </div>
                  ))
            )}

            {/* Sent requests tab */}
            {tab === 'sent' && (
              sent.length === 0
                ? <EmptyState text="No sent requests." />
                : sent.map(f => (
                    <div key={f.friendship_id} style={{
                      display: 'flex', alignItems: 'center', gap: '12px',
                      padding: '11px 16px', borderBottom: '1px solid var(--border)',
                    }}>
                      <AvatarWithDot name={f.username} src={f.avatar_url} size="md" />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500, fontSize: '14px' }}>{f.username}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <FiClock size={11} />
                          {f.status === 'pending' ? 'Pending' : f.status}
                        </div>
                      </div>
                    </div>
                  ))
            )}

            {/* Add friends tab */}
            {tab === 'add' && (
              <div>
                <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ position: 'relative' }}>
                    <FiSearch size={14} style={{
                      position: 'absolute', left: '10px', top: '50%',
                      transform: 'translateY(-50%)', color: 'var(--text-muted)',
                      pointerEvents: 'none',
                    }} />
                    <input className="input" placeholder="Search users by name or email..."
                      value={searchQ} onChange={e => setSearchQ(e.target.value)}
                      style={{ paddingLeft: '32px' }} autoFocus />
                  </div>
                </div>
                {results.map(u => {
                  const isFriend = friends.find(f => f.id === u.id)
                  const hasSent  = sent.find(s => s.id === u.id)
                  return (
                    <div key={u.id} style={{
                      display: 'flex', alignItems: 'center', gap: '12px',
                      padding: '11px 16px', borderBottom: '1px solid var(--border)',
                    }}>
                      <AvatarWithDot name={u.username} src={u.avatar_url}
                        online={u.is_online} size="md" />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 500, fontSize: '14px' }}>{u.username}</div>
                        <div style={{ fontSize: '12px', color: u.is_online ? 'var(--online)' : 'var(--text-muted)' }}>
                          {u.is_online ? '● Online' : '○ Offline'}
                        </div>
                      </div>
                      {isFriend ? (
                        <span style={{ fontSize: '12px', color: 'var(--accent)', fontWeight: 500 }}>
                          ✓ Friends
                        </span>
                      ) : hasSent ? (
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          Sent
                        </span>
                      ) : (
                        <button className="btn btn-primary"
                          style={{ fontSize: '12px', padding: '5px 14px' }}
                          onClick={() => sendRequest(u.id)}>
                          + Add
                        </button>
                      )}
                    </div>
                  )
                })}
                {searchQ && !results.length && (
                  <EmptyState text={`No users found for "${searchQ}"`} />
                )}
                {!searchQ && (
                  <EmptyState text="Search for people to add as friends" />
                )}
              </div>
            )}
          </>}
        </div>
      </div>
    </>
  )
}

function EmptyState({ text }) {
  return (
    <div style={{ padding: '32px', textAlign: 'center',
      color: 'var(--text-muted)', fontSize: '13px' }}>
      {text}
    </div>
  )
}