import { useEffect, useState } from 'react'
import { useSearchParams, Link, useNavigate } from 'react-router-dom'
import { BsChatDotsFill } from 'react-icons/bs'
import api from '../services/api'

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const navigate       = useNavigate()
  const token          = searchParams.get('token')

  // loading | success | error
  const [status, setStatus] = useState('loading')

  useEffect(() => {
    if (!token) return setStatus('error')

    api.get(`/auth/verify-email?token=${token}`)
      .then(() => {
        setStatus('success')
        // Auto redirect to login after 3 seconds
        setTimeout(() => navigate('/login'), 3000)
      })
      .catch(() => setStatus('error'))
  }, [token, navigate])

  return (
    <div className="auth-page">
      <div className="auth-card" style={{ textAlign: 'center' }}>

        <div className="auth-logo" style={{ justifyContent: 'center' }}>
          <div className="auth-logo-icon"><BsChatDotsFill size={22} /></div>
          <span className="auth-logo-text">Kura Kani</span>
        </div>

        {/* Loading state */}
        {status === 'loading' && (
          <>
            <span className="spinner" style={{ margin: '20px auto' }} />
            <h1 className="auth-title" style={{ marginTop: '16px' }}>
              Verifying your email...
            </h1>
            <p className="auth-subtitle">Please wait a moment.</p>
          </>
        )}

        {/* Success state */}
        {status === 'success' && (
          <>
            <div style={{ fontSize: '52px', margin: '8px 0 16px' }}>✅</div>
            <h1 className="auth-title">Email verified!</h1>
            <p className="auth-subtitle" style={{ marginBottom: '24px' }}>
              Your account is now fully active.
              Redirecting to login in 3 seconds...
            </p>
            <Link to="/login" className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center' }}>
              Go to login now
            </Link>
          </>
        )}

        {/* Error state */}
        {status === 'error' && (
          <>
            <div style={{ fontSize: '52px', margin: '8px 0 16px' }}>❌</div>
            <h1 className="auth-title">Verification failed</h1>
            <p className="auth-subtitle" style={{ marginBottom: '24px' }}>
              This link is invalid or has expired.
              Please request a new verification email.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <Link to="/login" className="btn btn-primary"
                style={{ width: '100%', justifyContent: 'center' }}>
                Back to login
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  )
}