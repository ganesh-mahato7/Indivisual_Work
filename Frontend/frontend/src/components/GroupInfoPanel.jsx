import { useState, useEffect } from 'react'
import { FiX, FiUserPlus, FiUserMinus, FiEdit2, FiLogOut, FiSearch, FiUsers } from 'react-icons/fi'
import { BsCameraFill } from 'react-icons/bs'
import api from '../services/api'
import toast from 'react-hot-toast'

export default function GroupInfoPanel({ conv, currentUser, onClose, onUpdated, onLeft }) {
  const [members,    setMembers]    = useState([])
  const [editing,    setEditing]    = useState(false)
  const [name,       setName]       = useState(conv.name || '')
  const [avatarFile, setAvatarFile] = useState(null)
  const [preview,    setPreview]    = useState(null)
  const [searchQ,    setSearchQ]    = useState('')
  const [results,    setResults]    = useState([])
  const [saving,     setSaving]     = useState(false)
  const [tab,        setTab]        = useState('members')

  const isAdmin = members.find(m => m.user_id === currentUser.id)?.role === 'admin'

  const loadMembers = async () => {
    try {
      const { data } = await api.get(`/conversations/group/${conv.id}/members`)
      setMembers(data)
    } catch {
      toast.error('Could not load members')
    }
  }

  useEffect(() => { loadMembers() }, [conv.id])

  useEffect(() => {
    if (!searchQ.trim()) return setResults([])
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get(`/users/search?q=${searchQ}`)
        const memberIds = new Set(members.map(m => m.user_id))
        setResults(data.filter(u => !memberIds.has(u.id)))
      } catch {}
    }, 300)
    return () => clearTimeout(t)
  }, [searchQ, members])

  const handleAvatarChange = (e) => {
    const file = e.target.files[0]
    if (!file) return
    setAvatarFile(file)
    setPreview(URL.createObjectURL(file))
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const fd = new FormData()
      fd.append('name', name.trim())
      if (avatarFile) fd.append('avatar', avatarFile)
      const { data } = await api.put(`/conversations/group/${conv.id}`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      toast.success('Group updated')
      setEditing(false)
      setAvatarFile(null)
      setPreview(null)
      onUpdated(data)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed')
    } finally {
      setSaving(false)
    }
  }

  const addMember = async (userId) => {
    try {
      await api.post(`/conversations/group/${conv.id}/members`, { userId })
      toast.success('Member added')
      loadMembers()
      setSearchQ('')
      setResults([])
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add member')
    }
  }

  const removeMember = async (userId, username) => {
    if (!window.confirm(`Remove ${username} from the group?`)) return
    try {
      await api.delete(`/conversations/group/${conv.id}/members/${userId}`)
      toast.success('Member removed')
      loadMembers()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove member')
    }
  }

  const leaveGroup = async () => {
    if (!window.confirm('Are you sure you want to leave this group?')) return
    try {
      await api.delete(`/conversations/group/${conv.id}/leave`)
      toast.success('Left group')
      onLeft()
    } catch {
      toast.error('Failed to leave group')
    }
  }

  const avatarSrc = preview || conv.avatar_url

  return (
    <>
      <div className="modal-backdrop" onClick={onClose} />
      <div className="modal-box">

        {/* Header */}
        <div className="modal-header">
          <div className="modal-title">
            <FiUsers size={18} color="var(--accent)" />
            Group Info
          </div>
          <button className="modal-close" onClick={onClose}>
            <FiX size={18} />
          </button>
        </div>

        <div style={{ overflowY: 'auto', flex: 1 }}>

          {/* Group avatar + name */}
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            gap: '14px', padding: '24px 20px', borderBottom: '1px solid var(--border)',
          }}>
            <label style={{
              cursor: isAdmin && editing ? 'pointer' : 'default',
              position: 'relative',
            }}>
              <div style={{
                width: '88px', height: '88px', borderRadius: '50%',
                background: 'var(--accent)', overflow: 'hidden',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '3px solid var(--border-strong)',
                boxShadow: '0 0 0 4px var(--accent-glow)',
              }}>
                {avatarSrc
                  ? <img src={avatarSrc} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
                  : <FiUsers size={34} color="white" />
                }
              </div>
              {isAdmin && editing && (
                <>
                  <div style={{
                    position: 'absolute', bottom: 2, right: 2,
                    background: 'var(--accent)', borderRadius: '50%',
                    width: '26px', height: '26px',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    border: '2px solid var(--bg-secondary)',
                  }}>
                    <BsCameraFill size={12} color="white" />
                  </div>
                  <input type="file" accept="image/*" onChange={handleAvatarChange}
                    style={{ display: 'none' }} />
                </>
              )}
            </label>

            {editing ? (
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <input className="input" value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Group name" maxLength={100} autoFocus />
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button className="btn btn-primary" onClick={handleSave}
                    disabled={saving} style={{ flex: 1 }}>
                    {saving ? <><span className="spinner" /> Saving...</> : 'Save'}
                  </button>
                  <button className="btn btn-ghost"
                    onClick={() => { setEditing(false); setPreview(null); setAvatarFile(null) }}
                    style={{ flex: 1 }}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: '18px', letterSpacing: '-0.3px' }}>
                  {conv.name}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {members.length} member{members.length !== 1 ? 's' : ''}
                </div>
                {isAdmin && (
                  <button className="btn btn-ghost" onClick={() => setEditing(true)}
                    style={{ marginTop: '10px', fontSize: '12px', gap: '6px', padding: '6px 14px' }}>
                    <FiEdit2 size={13} /> Edit group
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Tabs */}
          <div style={{ display: 'flex', borderBottom: '1px solid var(--border)' }}>
            {['members', ...(isAdmin ? ['add'] : [])].map(t => (
              <button key={t} onClick={() => setTab(t)} style={{
                flex: 1, padding: '11px', background: 'none', border: 'none',
                cursor: 'pointer', fontFamily: 'var(--font)',
                borderBottom: `2px solid ${tab === t ? 'var(--accent)' : 'transparent'}`,
                color: tab === t ? 'var(--accent)' : 'var(--text-secondary)',
                fontSize: '13px', fontWeight: 500, transition: 'all 0.15s',
              }}>
                {t === 'add' ? '+ Add Members' : `Members (${members.length})`}
              </button>
            ))}
          </div>

          {/* Members list */}
          {tab === 'members' && (
            <div>
              {members.map(m => (
                <div key={m.user_id} style={{
                  display: 'flex', alignItems: 'center', gap: '12px',
                  padding: '11px 16px', borderBottom: '1px solid var(--border)',
                }}>
                  <div style={{
                    width: '40px', height: '40px', borderRadius: '50%', flexShrink: 0,
                    background: 'var(--accent)', display: 'flex', alignItems: 'center',
                    justifyContent: 'center', color: 'white', fontWeight: 600,
                    fontSize: '15px', overflow: 'hidden',
                  }}>
                    {m.avatar_url
                      ? <img src={m.avatar_url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
                      : m.username[0].toUpperCase()
                    }
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 500, fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {m.username}
                      {m.user_id === currentUser.id && (
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>(you)</span>
                      )}
                    </div>
                    <div style={{
                      fontSize: '12px',
                      color: m.role === 'admin' ? 'var(--accent)' : 'var(--text-muted)',
                    }}>
                      {m.role === 'admin' ? '⭐ Admin' : 'Member'}
                    </div>
                  </div>
                  {isAdmin && m.user_id !== currentUser.id && (
                    <button onClick={() => removeMember(m.user_id, m.username)}
                      className="icon-btn" title="Remove member"
                      style={{ color: 'var(--danger)' }}>
                      <FiUserMinus size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Add members */}
          {tab === 'add' && (
            <div>
              <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
                <div style={{ position: 'relative' }}>
                  <FiSearch size={14} style={{
                    position: 'absolute', left: '10px', top: '50%',
                    transform: 'translateY(-50%)', color: 'var(--text-muted)',
                    pointerEvents: 'none',
                  }} />
                  <input className="input" placeholder="Search users to add..."
                    value={searchQ} onChange={e => setSearchQ(e.target.value)}
                    style={{ paddingLeft: '32px' }} autoFocus />
                </div>
              </div>
              {results.map(u => (
                <div key={u.id} style={{
                  display: 'flex', alignItems: 'center', gap: '12px',
                  padding: '11px 16px', borderBottom: '1px solid var(--border)',
                }}>
                  <div style={{
                    width: '40px', height: '40px', borderRadius: '50%', flexShrink: 0,
                    background: 'var(--accent)', display: 'flex', alignItems: 'center',
                    justifyContent: 'center', color: 'white', fontWeight: 600, overflow: 'hidden',
                  }}>
                    {u.avatar_url
                      ? <img src={u.avatar_url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
                      : u.username[0].toUpperCase()
                    }
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 500, fontSize: '14px' }}>{u.username}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{u.email}</div>
                  </div>
                  <button onClick={() => addMember(u.id)} className="btn btn-primary"
                    style={{ fontSize: '12px', padding: '6px 14px', gap: '5px' }}>
                    <FiUserPlus size={13} /> Add
                  </button>
                </div>
              ))}
              {searchQ && !results.length && (
                <div style={{ padding: '24px', textAlign: 'center',
                  color: 'var(--text-muted)', fontSize: '13px' }}>
                  No users found
                </div>
              )}
              {!searchQ && (
                <div style={{ padding: '24px', textAlign: 'center',
                  color: 'var(--text-muted)', fontSize: '13px' }}>
                  Search for people to add
                </div>
              )}
            </div>
          )}
        </div>

        {/* Leave group */}
        <div className="modal-footer">
          <button onClick={leaveGroup} className="btn btn-danger" style={{ width: '100%', gap: '8px' }}>
            <FiLogOut size={15} /> Leave Group
          </button>
        </div>
      </div>
    </>
  )
}