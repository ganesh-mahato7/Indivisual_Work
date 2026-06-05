import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BsChatDotsFill } from 'react-icons/bs'
import { FiUser, FiMail, FiLock, FiEye, FiEyeOff } from 'react-icons/fi'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate     = useNavigate()

  const [form,     setForm]     = useState({ username: '', email: '', password: '', confirm: '' })
  const [errors,   setErrors]   = useState({})
  const [loading,  setLoading]  = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [showConf, setShowConf] = useState(false)

  const validate = () => {
    const e = {}
    if (!form.username.trim())           e.username = 'Username is required'
    else if (form.username.length < 3)   e.username = 'At least 3 characters'
    else if (form.username.length > 50)  e.username = 'Max 50 characters'
    if (!form.email.trim())              e.email    = 'Email is required'
    else if (!/\S+@\S+\.\S+/.test(form.email)) e.email = 'Enter a valid email'
    if (!form.password)                  e.password = 'Password is required'
    else if (form.password.length < 8)   e.password = 'At least 8 characters'
    if (!form.confirm)                   e.confirm  = 'Please confirm your password'
    else if (form.confirm !== form.password) e.confirm = 'Passwords do not match'
    return e
  }

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    const e2 = validate()
    if (Object.keys(e2).length) return setErrors(e2)
    setErrors({})
    setLoading(true)
    try {
      await register(form.username.trim(), form.email.trim(), form.password)
      toast.success('Account created!')
      navigate('/')
    } catch (err) {
      const msg = err.response?.data?.message || 'Registration failed'
      toast.error(msg)
      if (msg.toLowerCase().includes('email'))
        setErrors(e => ({ ...e, email: msg }))
      if (msg.toLowerCase().includes('username'))
        setErrors(e => ({ ...e, username: msg }))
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
        <h1 className="auth-title">Create account</h1>
        <p className="auth-subtitle">Start chatting in seconds</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field">
            <label className="auth-label">Username</label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon"><FiUser size={15} /></span>
              <input className="input" type="text" placeholder="yourname"
                value={form.username}
                onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                autoComplete="username" autoFocus />
            </div>
            {errors.username && <span className="auth-error">{errors.username}</span>}
          </div>
          <div className="auth-field">
            <label className="auth-label">Email</label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon"><FiMail size={15} /></span>
              <input className="input" type="email" placeholder="you@example.com"
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                autoComplete="email" />
            </div>
            {errors.email && <span className="auth-error">{errors.email}</span>}
          </div>
          <div className="auth-field">
            <label className="auth-label">Password</label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon"><FiLock size={15} /></span>
              <input className="input"
                type={showPass ? 'text' : 'password'}
                placeholder="Min. 8 characters"
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                autoComplete="new-password"
                style={{ paddingRight: '38px' }} />
              <button type="button" className="auth-eye-btn"
                onClick={() => setShowPass(p => !p)}>
                {showPass ? <FiEyeOff size={15} /> : <FiEye size={15} />}
              </button>
            </div>
            {errors.password && <span className="auth-error">{errors.password}</span>}
          </div>
          <div className="auth-field">
            <label className="auth-label">Confirm password</label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon"><FiLock size={15} /></span>
              <input className="input"
                type={showConf ? 'text' : 'password'}
                placeholder="••••••••"
                value={form.confirm}
                onChange={e => setForm(f => ({ ...f, confirm: e.target.value }))}
                autoComplete="new-password"
                style={{ paddingRight: '38px' }} />
              <button type="button" className="auth-eye-btn"
                onClick={() => setShowConf(p => !p)}>
                {showConf ? <FiEyeOff size={15} /> : <FiEye size={15} />}
              </button>
            </div>
            {errors.confirm && <span className="auth-error">{errors.confirm}</span>}
          </div>
          <button type="submit" className="btn btn-primary"
            style={{ marginTop: '4px', width: '100%', padding: '11px' }}
            disabled={loading}>
            {loading
              ? <><span className="spinner" /> Creating account...</>
              : 'Create account'
            }
          </button>
        </form>
        <p className="auth-footer">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  )
}