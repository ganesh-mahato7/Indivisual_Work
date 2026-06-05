import { useState, useEffect } from 'react'
import { FiX, FiSearch, FiUsers, FiCheck } from 'react-icons/fi'
import { BsCameraFill } from 'react-icons/bs'
import api from '../services/api'
import toast from 'react-hot-toast'

export default function CreateGroupModal({ onClose, onCreate }) {
  const [step,       setStep]       = useState(1)
  const [name,       setName]       = useState('')
  const [avatarFile, setAvatarFile] = useState(null)
  const [preview,    setPreview]    = useState(null)
  const [searchQ,    setSearchQ]    = useState('')
  const [results,    setResults]    = useState([])
  const [selected,   setSelected]   = useState([])
  const [loading,    setLoading]    = useState(false)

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

  const toggleMember = (u) =>
    setSelected(prev =>
      prev.find(m => m.id === u.id)
        ? prev.filter(m => m.id !== u.id)
        : [...prev, u]
    )

  const handleAvatarChange = (e) => {
    const file = e.target.files[0]
    if (!file) return
    setAvatarFile(file)
    setPreview(URL.createObjectURL(file))
  }

  const handleCreate = async () => {
    if (!name.trim())     return toast.error('Group name is required')
    if (!selected.length) return toast.error('Add at least 1 member')
    setLoading(true)
    try {
      const fd = new FormData()
      fd.append('name', name.trim())
      fd.append('memberIds', JSON.stringify(selected.map(m => m.id)))
      if (avatarFile) fd.append('avatar', avatarFile)

      const { data } = await api.post('/conversations/group', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      toast.success(`Group "${name}" created!`)
      onCreate(data)
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create group')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <div className="modal-backdrop" onClick={onClose} />
      <div className="modal-box">

        {/* Header */}
        <div className="modal-header">
          <div className="modal-title">
            <FiUsers size={18} color="var(--accent)" />
            {step === 1 ? 'New Group Chat' : 'Add Members'}
          </div>
          <button className="modal-close" onClick={onClose}>
            <FiX size={18} />
          </button>
        </div>

        {/* Step indicator */}
        <div style={{ display: 'flex', padding: '10px 20px', gap: '8px' }}>
          {[1, 2].map(s => (
            <div key={s} style={{
              flex: 1, height: '3px', borderRadius: '3px',
              background: s <= step ? 'var(--accent)' : 'var(--border-strong)',
              transition: 'background 0.3s',
            }} />
          ))}
        </div>

        {/* Step 1 — Details */}
        {step === 1 && (
          <div style={{ padding: '16px 20px 20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>

            {/* Avatar */}
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <label style={{ cursor: 'pointer', position: 'relative' }}>
                <div style={{
                  width: '88px', height: '88px', borderRadius: '50%',
                  background: preview ? 'transparent' : 'var(--accent)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  overflow: 'hidden', border: '3px solid var(--border-strong)',
                  boxShadow: '0 0 0 4px var(--accent-glow)',
                }}>
                  {preview
                    ? <img src={preview} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
                    : <FiUsers size={34} color="white" />
                  }
                </div>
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
              </label>
            </div>

            {/* Name */}
            <div className="auth-field">
              <label className="auth-label">
                Group name <span style={{ color: 'var(--danger)' }}>*</span>
              </label>
              <input
                className="input"
                placeholder="e.g. Friends, Work Team..."
                value={name}
                onChange={e => setName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && name.trim() && setStep(2)}
                autoFocus
                maxLength={100}
              />
              <div style={{
                fontSize: '11px', color: 'var(--text-muted)',
                textAlign: 'right', marginTop: '2px',
              }}>
                {name.length}/100
              </div>
            </div>

            <button
              className="btn btn-primary"
              onClick={() => { if (!name.trim()) return toast.error('Group name is required'); setStep(2) }}
              style={{ width: '100%', padding: '11px' }}
            >
              Next — Add Members →
            </button>
          </div>
        )}

        {/* Step 2 — Members */}
        {step === 2 && (
          <>
            {/* Selected chips */}
            {selected.length > 0 && (
              <div style={{
                padding: '10px 14px', display: 'flex', flexWrap: 'wrap', gap: '6px',
                borderBottom: '1px solid var(--border)', maxHeight: '90px', overflowY: 'auto',
              }}>
                {selected.map(m => (
                  <div key={m.id} style={{
                    display: 'flex', alignItems: 'center', gap: '5px',
                    background: 'var(--accent-light)', borderRadius: 'var(--radius-full)',
                    padding: '3px 8px 3px 6px', fontSize: '12px',
                    color: 'var(--accent)', border: '1px solid rgba(29,158,117,0.3)',
                  }}>
                    <div style={{
                      width: '16px', height: '16px', borderRadius: '50%',
                      background: 'var(--accent)', color: 'white',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '9px', fontWeight: 700,
                    }}>
                      {m.username[0].toUpperCase()}
                    </div>
                    {m.username}
                    <button onClick={() => toggleMember(m)} style={{
                      background: 'none', border: 'none', cursor: 'pointer',
                      color: 'var(--accent)', display: 'flex', padding: 0,
                    }}>
                      <FiX size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Search */}
            <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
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

            {/* Results */}
            <div style={{ flex: 1, overflowY: 'auto', maxHeight: '260px' }}>
              {results.map(u => {
                const isSel = !!selected.find(m => m.id === u.id)
                return (
                  <div key={u.id} onClick={() => toggleMember(u)} style={{
                    display: 'flex', alignItems: 'center', gap: '12px',
                    padding: '10px 16px', cursor: 'pointer',
                    background: isSel ? 'var(--bg-active)' : 'none',
                    borderBottom: '1px solid var(--border)',
                    transition: 'background 0.1s',
                  }}
                    onMouseEnter={e => { if (!isSel) e.currentTarget.style.background = 'var(--bg-hover)' }}
                    onMouseLeave={e => { e.currentTarget.style.background = isSel ? 'var(--bg-active)' : 'none' }}
                  >
                    <div style={{
                      width: '38px', height: '38px', borderRadius: '50%', flexShrink: 0,
                      background: 'var(--accent)', display: 'flex', alignItems: 'center',
                      justifyContent: 'center', color: 'white', fontWeight: 600,
                      fontSize: '15px', overflow: 'hidden',
                    }}>
                      {u.avatar_url
                        ? <img src={u.avatar_url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
                        : u.username[0].toUpperCase()
                      }
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 500, fontSize: '14px' }}>{u.username}</div>
                      <div style={{ fontSize: '12px', color: u.is_online ? 'var(--online)' : 'var(--text-muted)' }}>
                        {u.is_online ? '● Online' : '○ Offline'}
                      </div>
                    </div>
                    <div style={{
                      width: '22px', height: '22px', borderRadius: '50%', flexShrink: 0,
                      border: `2px solid ${isSel ? 'var(--accent)' : 'var(--border-strong)'}`,
                      background: isSel ? 'var(--accent)' : 'none',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      transition: 'all 0.15s',
                    }}>
                      {isSel && <FiCheck size={12} color="white" />}
                    </div>
                  </div>
                )
              })}
              {searchQ && !results.length && (
                <div style={{ padding: '24px', textAlign: 'center',
                  color: 'var(--text-muted)', fontSize: '13px' }}>
                  No users found for "{searchQ}"
                </div>
              )}
              {!searchQ && (
                <div style={{ padding: '24px', textAlign: 'center',
                  color: 'var(--text-muted)', fontSize: '13px' }}>
                  Search for people to add to the group
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setStep(1)} style={{ flex: 1 }}>
                ← Back
              </button>
              <button
                className="btn btn-primary"
                onClick={handleCreate}
                disabled={loading || !selected.length}
                style={{ flex: 2 }}
              >
                {loading
                  ? <><span className="spinner" /> Creating...</>
                  : `Create Group${selected.length ? ` (${selected.length})` : ''}`
                }
              </button>
            </div>
          </>
        )}
      </div>
    </>
  )
}