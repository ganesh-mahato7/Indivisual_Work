import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiShieldUserLine } from 'react-icons/ri'
import { AvatarWithDot } from '../components/Sidebar'
import api from '../services/api'
import toast from 'react-hot-toast'

export default function AdminPage() {
  const navigate = useNavigate()
  const [users,   setUsers]   = useState([])
  const [total,   setTotal]   = useState(0)
  const [page,    setPage]    = useState(1)
  const [loading, setLoading] = useState(true)
  const [search,  setSearch]  = useState('')

  const load = async (p = 1) => {
    setLoading(true)
    try {
      const { data } = await api.get(`/admin/users?page=${p}&limit=20`)
      setUsers(data.users)
      setTotal(data.total)
      setPage(p)
    } catch {
      toast.error('Could not load users')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const toggleBan = async (id) => {
    try {
      const { data } = await api.put(`/admin/users/${id}/ban`)
      setUsers(prev => prev.map(u => u.id === id ? { ...u, is_banned: data.is_banned } : u))
      toast.success(data.is_banned ? 'User banned' : 'User unbanned')
    } catch {
      toast.error('Action failed')
    }
  }

  const filtered = users.filter(u =>
    u.username.toLowerCase().includes(search.toLowerCase()) ||
    u.email.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="admin-page">
      <div className="admin-container">
        <div className="admin-header">
          <div>
            <h1 className="admin-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <RiShieldUserLine color="var(--accent)" size={24} /> Admin Panel
            </h1>
            <p className="admin-subtitle">{total} total users registered</p>
          </div>
          <button className="btn btn-ghost" onClick={() => navigate('/')}>← Back to chat</button>
        </div>
        <div className="admin-search">
          <input className="input" placeholder="Search by username or email..."
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="admin-table-wrap">
          {loading ? (
            <div style={{ padding: '48px', display: 'flex', justifyContent: 'center' }}>
              <span className="spinner" />
            </div>
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  {['User', 'Email', 'Messages', 'Status', 'Joined', 'Action'].map(h => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(u => (
                  <tr key={u.id}>
                    <td>
                      <div className="admin-user-cell">
                        <AvatarWithDot name={u.username} src={u.avatar_url}
                          online={u.is_online} size="sm" />
                        <div>
                          <div className="admin-user-name">{u.username}</div>
                          {u.is_admin && <span className="admin-user-badge">Admin</span>}
                        </div>
                      </div>
                    </td>
                    <td style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{u.email}</td>
                    <td style={{ textAlign: 'center', fontSize: '13px' }}>{u.message_count}</td>
                    <td>
                      <span className={`status-pill ${
                        u.is_banned ? 'status-banned' : u.is_online ? 'status-online' : 'status-offline'
                      }`}>
                        {u.is_banned ? 'Banned' : u.is_online ? '● Online' : '○ Offline'}
                      </span>
                    </td>
                    <td style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {new Date(u.created_at).toLocaleDateString([], {
                        year: 'numeric', month: 'short', day: 'numeric',
                      })}
                    </td>
                    <td>
                      {!u.is_admin && (
                        <button onClick={() => toggleBan(u.id)}
                          className={`btn ${u.is_banned ? 'btn-ghost' : 'btn-danger'}`}
                          style={{ fontSize: '12px', padding: '5px 14px' }}>
                          {u.is_banned ? 'Unban' : 'Ban'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{
                      padding: '32px', textAlign: 'center',
                      color: 'var(--text-muted)', fontSize: '13px',
                    }}>
                      No users found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
        {total > 20 && (
          <div className="admin-pagination">
            <button className="btn btn-ghost"
              onClick={() => load(page - 1)} disabled={page === 1}>← Prev</button>
            <span className="admin-page-info">Page {page} of {Math.ceil(total / 20)}</span>
            <button className="btn btn-ghost"
              onClick={() => load(page + 1)}
              disabled={page >= Math.ceil(total / 20)}>Next →</button>
          </div>
        )}
      </div>
    </div>
  )
}