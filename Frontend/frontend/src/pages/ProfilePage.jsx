import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { FiEdit2, FiUserPlus, FiUserCheck, FiUserX, FiMessageCircle } from 'react-icons/fi'
import { BsCameraFill } from 'react-icons/bs'
import { useAuth } from '../context/AuthContext'
import api from '../services/api'
import toast from 'react-hot-toast'

export default function ProfilePage() {
  const { id }            = useParams()
  const { user, setUser } = useAuth()
  const navigate          = useNavigate()
  const isOwn             = id === user?.id

  const [profile,      setProfile]      = useState(null)
  const [friendship,   setFriendship]   = useState(null)
  const [editing,      setEditing]      = useState(false)
  const [form,         setForm]         = useState({ username: '', bio: '' })
  const [loading,      setLoading]      = useState(true)
  const [saving,       setSaving]       = useState(false)
  const [avatarFile,   setAvatarFile]   = useState(null)
  const [preview,      setPreview]      = useState(null)

  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await api.get(`/users/${id}`)
        setProfile(data)
        setForm({ username: data.username, bio: data.bio || '' })
        if (!isOwn) {
          const { data: fs } = await api.get(`/users/friends/status/${id}`)
          setFriendship(fs)
        }
      } catch {
        toast.error('User not found')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id, isOwn])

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
      fd.append('username', form.username)
      fd.append('bio', form.bio)
      if (avatarFile) fd.append('avatar', avatarFile)
      const { data } = await api.put('/users/me', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setProfile(data)
      setUser(prev => ({ ...prev, ...data }))
      setEditing(false)
      setAvatarFile(null)
      setPreview(null)
      toast.success('Profile updated!')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed')
    } finally {
      setSaving(false)
    }
  }

  const sendFriendRequest = async () => {
    try {
      const { data } = await api.post('/users/friends/request', { addresseeId: id })
      setFriendship(data)
      toast.success('Friend request sent!')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed')
    }
  }

  const respondRequest = async (status) => {
    if (!friendship) return
    try {
      const { data } = await api.put(`/users/friends/${friendship.friendship_id || friendship.id}/respond`, { status })
      setFriendship(data)
      toast.success(status === 'accepted' ? 'Friend request accepted!' : 'Request declined')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed')
    }
  }

  const removeFriend = async () => {
    if (!friendship) return
    if (!window.confirm('Remove this friend?')) return
    try {
      await api.delete(`/users/friends/${friendship.friendship_id || friendship.id}`)
      setFriendship(null)
      toast.success('Friend removed')
    } catch {
      toast.error('Failed')
    }
  }

  const startChat = async () => {
    try {
      const { data } = await api.post('/conversations', { targetUserId: id })
      navigate('/', { state: { openConv: data } })
    } catch {
      toast.error('Could not start conversation')
    }
  }

  const renderFriendButton = () => {
    if (!friendship) return (
      <button className="btn btn-primary" onClick={sendFriendRequest}
        style={{ gap: '7px' }}>
        <FiUserPlus size={15} /> Add Friend
      </button>
    )
    if (friendship.status === 'accepted') return (
      <div style={{ display: 'flex', gap: '8px' }}>
        <button className="btn btn-ghost" style={{ gap: '7px', color: 'var(--accent)' }}>
          <FiUserCheck size={15} /> Friends
        </button>
        <button className="btn btn-ghost" onClick={removeFriend}
          style={{ gap: '7px', color: 'var(--danger)' }}>
          <FiUserX size={14} /> Remove
        </button>
      </div>
    )
    if (friendship.status === 'pending') {
      const isRequester = friendship.requester_id === user.id
      if (isRequester) return (
        <button className="btn btn-ghost" disabled style={{ gap: '7px' }}>
          <FiUserPlus size={15} /> Request Sent
        </button>
      )
      return (
        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="btn btn-primary" onClick={() => respondRequest('accepted')}
            style={{ gap: '7px' }}>
            <FiUserCheck size={15} /> Accept
          </button>
          <button className="btn btn-ghost" onClick={() => respondRequest('blocked')}
            style={{ gap: '7px' }}>
            Decline
          </button>
        </div>
      )
    }
    return null
  }

  if (loading) return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      height: '100vh', background: 'var(--bg-primary)',
    }}>
      <span className="spinner" />
    </div>
  )

  if (!profile) return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      height: '100vh', background: 'var(--bg-primary)', color: 'var(--text-muted)',
    }}>
      User not found
    </div>
  )

  const avatarSrc = preview || profile.avatar_url

  return (
    <div className="profile-page">
      <div className="profile-container">
        <div className="profile-back">
          <button onClick={() => navigate('/')} className="btn btn-ghost">
            ← Back to chats
          </button>
        </div>
        <div className="profile-card">
          <div className="profile-avatar-wrap">
            <div className="profile-avatar-ring">
              {avatarSrc
                ? <img src={avatarSrc} className="profile-avatar-img" alt="" />
                : <div className="profile-avatar-placeholder">
                    {profile.username[0]?.toUpperCase()}
                  </div>
              }
              {isOwn && editing && (
                <label className="profile-avatar-edit">
                  <BsCameraFill size={12} color="white" />
                  <input type="file" accept="image/*"
                    onChange={handleAvatarChange} style={{ display: 'none' }} />
                </label>
              )}
            </div>
            <div style={{ textAlign: 'center' }}>
              <div className="profile-name">{profile.username}</div>
              <div className="profile-online"
                style={{ color: profile.is_online ? 'var(--online)' : 'var(--text-muted)' }}>
                {profile.is_online ? '● Online' : '○ Offline'}
              </div>
            </div>
            {!isOwn && (
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                {renderFriendButton()}
                <button className="btn btn-ghost" onClick={startChat} style={{ gap: '7px' }}>
                  <FiMessageCircle size={15} /> Message
                </button>
              </div>
            )}
          </div>

          {editing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="auth-field">
                <label className="auth-label">Username</label>
                <input className="input" value={form.username}
                  onChange={e => setForm(f => ({ ...f, username: e.target.value }))} />
              </div>
              <div className="auth-field">
                <label className="auth-label">Bio</label>
                <textarea className="input" rows={3} value={form.bio}
                  placeholder="Tell people about yourself..."
                  onChange={e => setForm(f => ({ ...f, bio: e.target.value }))}
                  style={{ resize: 'vertical' }} />
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button className="btn btn-primary" onClick={handleSave}
                  disabled={saving} style={{ flex: 1 }}>
                  {saving ? <><span className="spinner" /> Saving...</> : 'Save changes'}
                </button>
                <button className="btn btn-ghost"
                  onClick={() => { setEditing(false); setPreview(null); setAvatarFile(null) }}
                  style={{ flex: 1 }}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div className="profile-field">
                <div className="profile-field-label">Email</div>
                <div className="profile-field-value">{profile.email}</div>
              </div>
              <div className="profile-field">
                <div className="profile-field-label">Bio</div>
                <div className={profile.bio ? 'profile-field-value' : 'profile-field-empty'}>
                  {profile.bio || 'No bio yet'}
                </div>
              </div>
              <div className="profile-field">
                <div className="profile-field-label">Member since</div>
                <div className="profile-field-value">
                  {new Date(profile.created_at).toLocaleDateString([], {
                    year: 'numeric', month: 'long', day: 'numeric',
                  })}
                </div>
              </div>
              {isOwn && (
                <button className="btn btn-primary"
                  onClick={() => setEditing(true)}
                  style={{ marginTop: '6px', gap: '8px' }}>
                  <FiEdit2 size={14} /> Edit profile
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}