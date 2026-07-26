import { useState } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { BsChatDotsFill } from 'react-icons/bs'
import { FiLock, FiEye, FiEyeOff } from 'react-icons/fi'
import api from '../services/api'
import toast from 'react-hot-toast'

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const navigate       = useNavigate()
  const token          = searchParams.get('token')

  const [password,  setPassword]  = useState('')
  const [confirm,   setConfirm]   = useState('')
  const [showPass,  setShowPass]  = useState(false)
  const [showConf,  setShowConf]  = useState(false)
  const [loading,   setLoading]   = useState(false)
  const [errors,    setErrors]    = useState({})

  // ── No token in URL ────────────────────────────────
  if (!token) return (
    <div className="auth-page">
      <div className="auth-card" style={{ textAlign: 'center' }}>
        <div className="auth-logo" style={{ justifyContent: 'center' }}>
          <div className="auth-logo-icon"><BsChatDotsFill size={22} /></div>
          <span className="auth-logo-text">Kura Kani</span>
        </div>
        <div style={{ fontSize: '52px', margin: '8px 0 16px' }}>❌</div>
        <h1 className="auth-title">Invalid link</h1>
        <p className="auth-subtitle" style={{ marginBottom: '24px' }}>
          This reset link is missing or invalid. Please request a new one.
        </p>
        <Link to="/forgot-password" className="btn btn-primary"
          style={{ width: '100%', justifyContent: 'center' }}>
          Request new link
        </Link>
      </div>
    </div>
  )

  const validate = () => {
    const e = {}
    if (!password)              e.password = 'Password is required'
    else if (password.length < 8) e.password = 'At least 8 characters'
    if (!confirm)               e.confirm  = 'Please confirm your password'
    else if (password !== confirm) e.confirm = 'Passwords do not match'
    return e
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length) return setErrors(errs)
    setErrors({})
    setLoading(true)
    try {
      await api.post('/auth/reset-password', { token, password })
      toast.success('Password reset successfully!')
      navigate('/login')
    } catch (err) {
      const msg = err.response?.data?.message || 'Reset failed'
      toast.error(msg)
      if (msg.toLowerCase().includes('expired')) {
        setErrors({ password: 'This link has expired. Please request a new one.' })
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="auth-logo-icon"><BsChatDotsFill size={22} /></div>
          <span className="auth-logo-text">Kura Kani</span>
        </div>

        <h1 className="auth-title">Set new password</h1>
        <p className="auth-subtitle">
          Choose a strong password for your account.
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field">
            <label className="auth-label">New password</label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon"><FiLock size={15} /></span>
              <input
                className="input"
                type={showPass ? 'text' : 'password'}
                placeholder="Min. 8 characters"
                value={password}
                onChange={e => { setPassword(e.target.value); setErrors(p => ({ ...p, password: '' })) }}
                style={{ paddingRight: '38px' }}
                autoFocus
              />
              <button type="button" className="auth-eye-btn"
                onClick={() => setShowPass(p => !p)}>
                {showPass ? <FiEyeOff size={15} /> : <FiEye size={15} />}
              </button>
            </div>
            {errors.password && <span className="auth-error">{errors.password}</span>}
          </div>

          <div className="auth-field">
            <label className="auth-label">Confirm new password</label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon"><FiLock size={15} /></span>
              <input
                className="input"
                type={showConf ? 'text' : 'password'}
                placeholder="••••••••"
                value={confirm}
                onChange={e => { setConfirm(e.target.value); setErrors(p => ({ ...p, confirm: '' })) }}
                style={{ paddingRight: '38px' }}
              />
              <button type="button" className="auth-eye-btn"
                onClick={() => setShowConf(p => !p)}>
                {showConf ? <FiEyeOff size={15} /> : <FiEye size={15} />}
              </button>
            </div>
            {errors.confirm && <span className="auth-error">{errors.confirm}</span>}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', padding: '11px' }}
            disabled={loading}
          >
            {loading
              ? <><span className="spinner" /> Resetting...</>
              : 'Reset password'
            }
          </button>
        </form>

        <p className="auth-footer">
          <Link to="/forgot-password">Request a new link</Link>
        </p>
      </div>
    </div>
  )
}