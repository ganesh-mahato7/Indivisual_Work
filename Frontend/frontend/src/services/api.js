import axios from 'axios'

const api = axios.create({
  baseURL:         import.meta.env.VITE_API_URL,
  withCredentials: true,
})

api.interceptors.request.use((config) => {
  const token = window.__accessToken
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true
      try {
        const { data } = await axios.post(
          `${import.meta.env.VITE_API_URL}/auth/refresh`,
          {},
          { withCredentials: true }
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