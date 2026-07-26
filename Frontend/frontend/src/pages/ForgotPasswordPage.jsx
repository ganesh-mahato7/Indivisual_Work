import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BsChatDotsFill } from 'react-icons/bs'
import { FiMail, FiArrowLeft } from 'react-icons/fi'
import api from '../services/api'
import toast from 'react-hot-toast'

export default function ForgotPasswordPage() {
  const [email,   setEmail]   = useState('')
  const [loading, setLoading] = useState(false)
  const [sent,    setSent]    = useState(false)
  const [error,   setError]   = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!email.trim()) return setError('Email is required')
    if (!/\S+@\S+\.\S+/.test(email)) return setError('Enter a valid email')
    setError('')
    setLoading(true)
    try {
      await api.post('/auth/forgot-password', { email: email.trim() })
      // Always show success — never reveal if email exists (prevents enumeration)
      setSent(true)
    } catch {
      // Even on error, show success message — same reason
      setSent(true)
    } finally {
      setLoading(false)
    }
  }

  // ── Success state ──────────────────────────────────
  if (sent) return (
    <div className="auth-page">
      <div className="auth-card" style={{ textAlign: 'center' }}>
        <div className="auth-logo" style={{ justifyContent: 'center' }}>
          <div className="auth-logo-icon"><BsChatDotsFill size={22} /></div>
          <span className="auth-logo-text">Kura Kani</span>
        </div>
        <div style={{ fontSize: '52px', margin: '8px 0 16px' }}>📧</div>
        <h1 className="auth-title">Check your inbox</h1>
        <p className="auth-subtitle" style={{ marginBottom: '24px' }}>
          If that email is registered, you'll receive a password reset link shortly.
          Check your spam folder too.
        </p>
        <Link to="/login" className="btn btn-primary"
          style={{ width: '100%', justifyContent: 'center', gap: '8px' }}>
          <FiArrowLeft size={15} /> Back to login
        </Link>
      </div>
    </div>
  )

  // ── Form state ─────────────────────────────────────
  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="auth-logo-icon"><BsChatDotsFill size={22} /></div>
          <span className="auth-logo-text">Kura Kani</span>
        </div>

        <h1 className="auth-title">Forgot password?</h1>
        <p className="auth-subtitle">
          Enter your email and we'll send you a reset link.
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field">
            <label className="auth-label">Email address</label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon"><FiMail size={15} /></span>
              <input
                className="input"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={e => { setEmail(e.target.value); setError('') }}
                autoFocus
              />
            </div>
            {error && <span className="auth-error">{error}</span>}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', padding: '11px' }}
            disabled={loading}
          >
            {loading
              ? <><span className="spinner" /> Sending link...</>
              : 'Send reset link'
            }
          </button>
        </form>

        <p className="auth-footer">
          Remember it? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  )
}