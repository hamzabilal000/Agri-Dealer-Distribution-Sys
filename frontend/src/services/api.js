import axios from 'axios'
import { dropAllChats } from '../utils/savedChat.js'

// For actions the user waits on: the server can be asleep, but never wait forever
export const ONE_MINUTE = { timeout: 60000 }
export const SLOW_AFTER = 8000 // when to say that the server is starting

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

// Request interceptor - attach token + branchId
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  // Attach selected branch ID to every request
  const branchId = localStorage.getItem('selectedBranchId')
  if (branchId && !config.headers['x-branch-id']) {
    config.headers['x-branch-id'] = branchId
  }
  return config
})

// Response interceptor - handle 401
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // An answer to an older token must not remove the new one (the password was just changed)
    const token = localStorage.getItem('token')
    const older = token && error.config?.headers?.Authorization !== `Bearer ${token}`
    if (error.response?.status === 401 && !older) {
      localStorage.removeItem('token')
      dropAllChats()
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

export default api
