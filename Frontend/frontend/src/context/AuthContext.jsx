import { createContext, useState, useEffect } from 'react'
import api from '../services/api'

export const AuthContext = createContext(null)

const parseJwt = (token) => {
  try { return JSON.parse(atob(token.split('.')[1])) }
  catch { return null }
}

let refreshInProgress = false

export const AuthProvider = ({ children }) => {
  const [user,    setUser]    = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (refreshInProgress) return
    refreshInProgress = true

    let cancelled = false
    const timeout = setTimeout(() => {
      if (!cancelled) {
        window.__accessToken = null
        setUser(null)
        setLoading(false)
      }
    }, 5000)

    const restore = async () => {
      try {
        const { data: refreshData } = await api.post('/auth/refresh')
        if (cancelled) return
        window.__accessToken = refreshData.accessToken
        const decoded = parseJwt(refreshData.accessToken)
        if (!decoded?.id) throw new Error('Invalid token')
        const { data: userData } = await api.get(`/users/${decoded.id}`)
        if (cancelled) return
        setUser(userData)
      } catch {
        if (!cancelled) {
          window.__accessToken = null
          setUser(null)
        }
      } finally {
        if (!cancelled) {
          clearTimeout(timeout)
          setLoading(false)
          refreshInProgress = false
        }
      }
    }

    restore()
    return () => { cancelled = true; clearTimeout(timeout) }
  }, [])

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password })
    window.__accessToken = data.accessToken
    setUser(data.user)
    return data.user
  }

  const register = async (username, email, password) => {
    const { data } = await api.post('/auth/register', { username, email, password })
    return data
  }

  const logout = async () => {
    try { await api.post('/auth/logout') } catch {}
    window.__accessToken = null
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, setUser, login, register, logout, loading }}>
      {children}
    </AuthContext.Provider>
  )
}