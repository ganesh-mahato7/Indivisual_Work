import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BsChatDotsFill } from 'react-icons/bs'
import { FiMail, FiLock, FiEye, FiEyeOff } from 'react-icons/fi'
import { useAuth } from '../hooks/useAuth'
import api from '../services/api'
import toast from 'react-hot-toast'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate  = useNavigate()

  const [form,       setForm]       = useState({ email: '', password: '' })
  const [errors,     setErrors]     = useState({})
  const [loading,    setLoading]    = useState(false)
  const [showPass,   setShowPass]   = useState(false)
  const [unverified, setUnverified] = useState(false)

  const validate = () => {
    const e = {}
    if (!form.email.trim())
      e.email = 'Email is required'
    else if (!/\S+@\S+\.\S+/.test(form.email))
      e.email = 'Enter a valid email'
    if (!form.password)
      e.password = 'Password is required'
    return e
  }

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    const e2 = validate()
    if (Object.keys(e2).length) return setErrors(e2)
    setErrors({})
    setUnverified(false)
    setLoading(true)
    try {
      await login(form.email.trim(), form.password)
      toast.success('Welcome back!')
      navigate('/')
    } catch (err) {
      const msg  = err.response?.data?.message || 'Login failed'
      const code = err.response?.data?.code
      if (code === 'EMAIL_NOT_VERIFIED') {
        setUnverified(true)
        toast.error('Please verify your email first')
      } else {
        toast.error(msg)
        setErrors({ password: 'Invalid email or password' })
      }
    } finally {
      setLoading(false)
    }
  }

  const resendVerification = async () => {
    try {
      await api.post('/auth/resend-verification', { email: form.email.trim() })
      toast.success('Verification email sent! Check your inbox.')
    } catch {
      toast.error('Could not send email. Try again later.')
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">

        <div className="auth-logo">
          <div className="auth-logo-icon"><BsChatDotsFill size={22} /></div>
          <span className="auth-logo-text">Kura Kani</span>
        </div>

        <h1 className="auth-title">Welcome back</h1>
        <p className="auth-subtitle">Sign in to continue chatting</p>

        <form className="auth-form" onSubmit={handleSubmit}>

          {/* Email */}
          <div className="auth-field">
            <label className="auth-label">Email</label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon"><FiMail size={15} /></span>
              <input
                className="input"
                type="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                autoComplete="email"
                autoFocus
              />
            </div>
            {errors.email && <span className="auth-error">{errors.email}</span>}
          </div>

          {/* Password */}
          <div className="auth-field">
            <label className="auth-label">Password</label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon"><FiLock size={15} /></span>
              <input
                className="input"
                type={showPass ? 'text' : 'password'}
                placeholder="••••••••"
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                autoComplete="current-password"
                style={{ paddingRight: '38px' }}
              />
              <button type="button" className="auth-eye-btn"
                onClick={() => setShowPass(p => !p)}>
                {showPass ? <FiEyeOff size={15} /> : <FiEye size={15} />}
              </button>
            </div>
            {errors.password && <span className="auth-error">{errors.password}</span>}
          </div>

          {/* Email not verified banner */}
          {unverified && (
            <div style={{
              background:     'rgba(245,158,11,0.1)',
              border:         '1px solid rgba(245,158,11,0.3)',
              borderRadius:   'var(--radius-sm)',
              padding:        '10px 14px',
              fontSize:       '13px',
              color:          'var(--warning)',
              display:        'flex',
              alignItems:     'center',
              justifyContent: 'space-between',
              gap:            '10px',
            }}>
              <span>⚠️ Email not verified</span>
              <button type="button" onClick={resendVerification}
                style={{
                  background: 'none', border: 'none',
                  cursor: 'pointer', color: 'var(--accent)',
                  fontSize: '13px', fontWeight: 500,
                }}>
                Resend email
              </button>
            </div>
          )}

          {/* Forgot password */}
          <div style={{ textAlign: 'right', marginTop: '-4px' }}>
            <Link to="/forgot-password" style={{
              fontSize: '12px', color: 'var(--text-muted)',
              textDecoration: 'none', transition: 'color 0.15s',
            }}
              onMouseEnter={e => e.target.style.color = 'var(--accent)'}
              onMouseLeave={e => e.target.style.color = 'var(--text-muted)'}
            >
              Forgot password?
            </Link>
          </div>

          {/* Submit */}
          <button type="submit" className="btn btn-primary"
            style={{ marginTop: '4px', width: '100%', padding: '11px' }}
            disabled={loading}>
            {loading
              ? <><span className="spinner" /> Signing in...</>
              : 'Sign in'
            }
          </button>
        </form>

        <p className="auth-footer">
          Don't have an account? <Link to="/register">Create one</Link>
        </p>
      </div>
    </div>
  )
}