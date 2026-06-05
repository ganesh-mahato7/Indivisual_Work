import { useState } from 'react'
import { FiX, FiSearch } from 'react-icons/fi'
import { formatTime, formatDividerDate } from '../utils/formatDate'
import api from '../services/api'
import toast from 'react-hot-toast'

export default function SearchPanel({ conv, onClose, onJumpTo }) {
  const [query,   setQuery]   = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)

  const search = async (q) => {
    if (!q.trim()) return setResults([])
    setLoading(true)
    setSearched(true)
    try {
      const { data } = await api.get(
        `/messages/search?q=${encodeURIComponent(q)}&conversationId=${conv.id}`
      )
      setResults(data)
    } catch {
      toast.error('Search failed')
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (e) => {
    setQuery(e.target.value)
    if (!e.target.value.trim()) {
      setResults([])
      setSearched(false)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') search(query)
  }

  return (
    <>
      <div className="modal-backdrop" onClick={onClose} />
      <div className="modal-box" style={{ maxWidth: '480px' }}>

        <div className="modal-header">
          <div className="modal-title">
            <FiSearch size={17} color="var(--accent)" />
            Search Messages
          </div>
          <button className="modal-close" onClick={onClose}><FiX size={18} /></button>
        </div>

        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ position: 'relative' }}>
            <FiSearch size={14} style={{
              position: 'absolute', left: '10px', top: '50%',
              transform: 'translateY(-50%)', color: 'var(--text-muted)',
              pointerEvents: 'none',
            }} />
            <input
              className="input"
              placeholder="Search in this conversation..."
              value={query}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              style={{ paddingLeft: '32px', paddingRight: '90px' }}
              autoFocus
            />
            <button className="btn btn-primary"
              style={{ position: 'absolute', right: '4px', top: '50%',
                transform: 'translateY(-50%)', fontSize: '12px', padding: '5px 12px' }}
              onClick={() => search(query)}>
              Search
            </button>
          </div>
        </div>

        <div style={{ overflowY: 'auto', flex: 1, maxHeight: '420px' }}>
          {loading && (
            <div style={{ padding: '32px', display: 'flex', justifyContent: 'center' }}>
              <span className="spinner" />
            </div>
          )}

          {!loading && searched && results.length === 0 && (
            <div style={{ padding: '32px', textAlign: 'center',
              color: 'var(--text-muted)', fontSize: '13px' }}>
              No messages found for "{query}"
            </div>
          )}

          {!loading && results.map(msg => (
            <div key={msg.id}
              onClick={() => { onJumpTo(msg.id); onClose() }}
              style={{
                padding: '12px 16px', borderBottom: '1px solid var(--border)',
                cursor: 'pointer', transition: 'background 0.1s',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-hover)'}
              onMouseLeave={e => e.currentTarget.style.background = 'none'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <div style={{
                  width: '24px', height: '24px', borderRadius: '50%',
                  background: 'var(--accent)', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', color: 'white', fontSize: '10px', fontWeight: 700,
                  flexShrink: 0,
                }}>
                  {msg.sender?.username?.[0]?.toUpperCase()}
                </div>
                <span style={{ fontWeight: 500, fontSize: '13px' }}>{msg.sender?.username}</span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: 'auto' }}>
                  {formatDividerDate(msg.created_at)} {formatTime(msg.created_at)}
                </span>
              </div>

              {msg.highlight ? (
                <div
                  className="search-highlight"
                  dangerouslySetInnerHTML={{ __html: msg.highlight }}
                />
              ) : (
                <div style={{
                  fontSize: '13px', color: 'var(--text-secondary)',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>
                  {msg.content}
                </div>
              )}
            </div>
          ))}

          {!searched && (
            <div style={{ padding: '32px', textAlign: 'center',
              color: 'var(--text-muted)', fontSize: '13px' }}>
              Type a keyword and press Enter to search
            </div>
          )}
        </div>
      </div>
    </>
  )
}