import { createContext, useContext, useState, useEffect } from 'react'
import api, { ONE_MINUTE, SLOW_AFTER } from '../services/api.js'
import { dropAllChats } from '../utils/savedChat.js'

const AuthContext = createContext(null)

const firstStep = () => (localStorage.getItem('token') ? 'running' : 'done')

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [check, setCheck] = useState(firstStep) // login check: running, slow, failed or done
  const [attempt, setAttempt] = useState(0)
  const [selectedBranch, setSelectedBranch] = useState(() => {
    try { return JSON.parse(localStorage.getItem('selectedBranch')) } catch { return null }
  })

  // Check the saved login when the app opens, and again on every "Try again"
  useEffect(() => {
    if (!localStorage.getItem('token')) return
    const controller = new AbortController()
    const slowTimer = setTimeout(() => setCheck('slow'), SLOW_AFTER)

    const verify = async () => {
      try {
        const { data } = await api.get('/auth/verify', { ...ONE_MINUTE, signal: controller.signal })
        if (!data.success) throw new Error('Unexpected answer from the server')
        setUser(data.user)
        setCheck('done')
      } catch (err) {
        if (controller.signal.aborted) return
        // Only a 401 means the login is over. Anything else keeps it for the next try.
        if (err.response?.status === 401) {
          localStorage.removeItem('token')
          dropAllChats()
          setCheck('done')
        } else {
          setCheck('failed')
        }
      } finally {
        clearTimeout(slowTimer)
      }
    }
    verify()

    return () => {
      clearTimeout(slowTimer)
      controller.abort()
    }
  }, [attempt])

  const retryCheck = () => {
    setCheck(firstStep())
    setAttempt((n) => n + 1)
  }

  // Read the user again without the splash, for example after the profile is changed
  const checkAuth = async () => {
    try {
      const { data } = await api.get('/auth/verify')
      if (data.success) setUser(data.user)
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem('token')
        setUser(null)
      }
    }
  }

  const login = async (username, password) => {
    const { data } = await api.post('/auth/login', { username, password }, ONE_MINUTE)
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
    forgetLogin()
  }

  // Throws when the server did not do it, so the question box can show the error
  const logoutAll = async () => {
    await api.post('/auth/logout-all', {}, ONE_MINUTE)
    forgetLogin()
  }

  const forgetLogin = () => {
    localStorage.removeItem('token')
    dropAllChats()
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
    <AuthContext.Provider value={{
      user, loading: check === 'running' || check === 'slow', slow: check === 'slow', failed: check === 'failed',
      retryCheck, login, logout, logoutAll, checkAuth, selectedBranch, selectBranch,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
