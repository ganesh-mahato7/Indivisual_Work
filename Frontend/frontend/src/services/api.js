import axios from 'axios'

/**
 * Axios instance.
 * withCredentials: true — sends httpOnly refresh cookie automatically.
 * timeout: 10s — don't hang forever.
 */
const api = axios.create({
  baseURL:         import.meta.env.VITE_API_URL,
  withCredentials: true,
  timeout:         10000,
})

/**
 * Request interceptor.
 *
 * Attaches two headers to every request:
 * 1. Authorization: Bearer <accessToken> — JWT from memory
 * 2. X-Admin-Secret — only sent on /admin/* routes
 *
 * The admin secret is only sent when the route needs it.
 * Regular API calls never include the secret header.
 */
api.interceptors.request.use((config) => {
  // Attach access token
  const token = window.__accessToken
  if (token) config.headers.Authorization = `Bearer ${token}`

  /**
   * Attach admin secret ONLY for admin routes.
   * This prevents the secret from leaking in non-admin requests
   * which could be logged by proxies or network monitors.
   */
  const isAdminRoute = config.url?.includes('/admin')
  if (isAdminRoute && import.meta.env.VITE_ADMIN_SECRET) {
    config.headers['X-Admin-Secret'] = import.meta.env.VITE_ADMIN_SECRET
  }

  return config
})

/**
 * Response interceptor.
 * Silently refreshes access token on 401 and retries.
 * Skips retry for auth endpoints to prevent infinite loops.
 */
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config
    const isAuthEndpoint = original.url?.includes('/auth/')
    if (isAuthEndpoint) return Promise.reject(error)

    if (error.response?.status === 401 && !original._retry) {
      original._retry = true
      try {
        const { data } = await axios.post(
          `${import.meta.env.VITE_API_URL}/auth/refresh`,
          {},
          { withCredentials: true, timeout: 10000 }
        )
        window.__accessToken = data.accessToken
        original.headers.Authorization = `Bearer ${data.accessToken}`
        return api(original)
      } catch {
        window.__accessToken = null
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

export default api