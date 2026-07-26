import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthProvider }   from './context/AuthContext'
import { SocketProvider }  from './context/SocketContext'
import ProtectedRoute      from './routes/ProtectedRoute'
import LoginPage           from './pages/LoginPage'
import RegisterPage        from './pages/RegisterPage'
import ChatPage            from './pages/ChatPage'
import ProfilePage         from './pages/ProfilePage'
import AdminPage           from './pages/AdminPage'
import ForgotPasswordPage  from './pages/ForgotPasswordPage'
import ResetPasswordPage   from './pages/ResetPasswordPage'
import VerifyEmailPage     from './pages/VerifyEmailPage'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SocketProvider>
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 3500,
              style: {
                background:   'var(--bg-elevated)',
                color:        'var(--text-primary)',
                border:       '1px solid var(--border-strong)',
                fontSize:     '13px',
                borderRadius: '10px',
              },
            }}
          />
          <Routes>
            {/* ── Public routes ── */}
            <Route path="/login"           element={<LoginPage />} />
            <Route path="/register"        element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password"  element={<ResetPasswordPage />} />
            <Route path="/verify-email"    element={<VerifyEmailPage />} />

            {/* ── Protected routes ── */}
            <Route path="/" element={
              <ProtectedRoute><ChatPage /></ProtectedRoute>
            } />
            <Route path="/profile/:id" element={
              <ProtectedRoute><ProfilePage /></ProtectedRoute>
            } />
            <Route path="/admin" element={
              <ProtectedRoute adminOnly><AdminPage /></ProtectedRoute>
            } />

            {/* ── Catch all ── */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </SocketProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}