import { createContext, useContext, useState, useEffect } from 'react'
import api from '../services/api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [selectedBranch, setSelectedBranch] = useState(() => {
    try { return JSON.parse(localStorage.getItem('selectedBranch')) } catch { return null }
  })

  useEffect(() => {
    checkAuth()
  }, [])

  const checkAuth = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) {
        setLoading(false)
        return
      }
      const { data } = await api.get('/auth/verify')
      if (data.success) {
        setUser(data.user)
      }
    } catch {
      localStorage.removeItem('token')
      setUser(null)
    } finally {
      setLoading(false)
    }
  }

  const login = async (username, password) => {
    const { data } = await api.post('/auth/login', { username, password })
    if (data.success) {
      localStorage.setItem('token', data.token)
      setUser(data.user)
    }
    return data
  }

  const logout = async () => {
    try {
      await api.post('/auth/logout')
    } catch { /* ignore */ }
    localStorage.removeItem('token')
    localStorage.removeItem('selectedBranch')
    localStorage.removeItem('selectedBranchId')
    setUser(null)
    setSelectedBranch(null)
  }

  const selectBranch = (branch) => {
    if (branch) {
      localStorage.setItem('selectedBranch', JSON.stringify(branch))
      localStorage.setItem('selectedBranchId', branch._id)
    } else {
      localStorage.removeItem('selectedBranch')
      localStorage.removeItem('selectedBranchId')
    }
    setSelectedBranch(branch)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, checkAuth, selectedBranch, selectBranch }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
