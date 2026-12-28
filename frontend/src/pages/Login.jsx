import { useState, useEffect } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import api, { ONE_MINUTE, SLOW_AFTER } from '../services/api.js'
import toast from 'react-hot-toast'
import { HiOutlineEye, HiOutlineEyeOff, HiOutlineLockClosed, HiOutlineUser } from 'react-icons/hi'

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ username: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [slow, setSlow] = useState(false)
  const [problem, setProblem] = useState('') // shown in the form until the next try
  const [opening, setOpening] = useState(false) // signed in, but the branch is not chosen yet
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setTimeout(() => setMounted(true), 100)
  }, [])

  useEffect(() => {
    if (!loading) return
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER)
    return () => { clearTimeout(timer); setSlow(false) }
  }, [loading])

  if (user && !opening) return <Navigate to="/" replace />

  const NO_ANSWER = 'No internet or server is not answering. Please try again.'

  // The setup page is only for a server that really answers "no branches"
  const openShop = async () => {
    setLoading(true)
    setProblem('')
    try {
      const { data } = await api.get('/branches', ONE_MINUTE)
      if (!Array.isArray(data.branches)) throw new Error('Unexpected answer from the server')
      if (data.branches.length === 0) {
        navigate('/branch-setup')
      } else if (data.branches.length > 1) {
        navigate('/select-branch')
      } else {
        localStorage.setItem('selectedBranch', JSON.stringify(data.branches[0]))
        localStorage.setItem('selectedBranchId', data.branches[0]._id)
        navigate('/')
      }
    } catch {
      setProblem('You are signed in, but your branches could not be loaded. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (opening) return openShop()
    if (!form.username || !form.password) return toast.error('Please fill in all fields')
    setLoading(true)
    setProblem('')
    setOpening(true)
    try {
      const data = await login(form.username, form.password)
      if (data.success) {
        toast.success('Welcome back!')
        return await openShop()
      }
      setOpening(false)
      toast.error(data.message || 'Login failed')
    } catch (err) {
      setOpening(false)
      if (err.response) toast.error(err.response.data?.message || 'Login failed. Please try again.')
      else setProblem(NO_ANSWER)
    } finally {
      setLoading(false)
    }
  }

  const features = [
    { icon: '🛒', title: 'Make Sales Easily', desc: 'Create invoices in seconds' },
    { icon: '📦', title: 'Track Your Stock', desc: 'Know what you have, always' },
    { icon: '💰', title: 'Manage Money', desc: 'Receivables, payables, cash book' },
    { icon: '🏢', title: 'Multiple Branches', desc: 'Run all branches from one place' },
  ]

  return (
    <div style={{
      height: '100vh', width: '100vw', display: 'flex', overflow: 'hidden',
      background: 'linear-gradient(135deg, #0a1f14 0%, #164228 40%, #1a5035 70%, #0e2d1b 100%)',
    }}>
      {/* ─── Left Panel ─── */}
      <div className="hidden lg:flex" style={{
        width: '54%', position: 'relative', overflow: 'hidden',
      }}>
        {/* Animated orbs */}
        <div style={{
          position: 'absolute', width: '40vw', height: '40vw', maxWidth: '450px', maxHeight: '450px', borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(34,167,107,0.15) 0%, transparent 70%)',
          top: '-8%', right: '-5%', animation: 'loginFloat 8s ease-in-out infinite',
        }} />
        <div style={{
          position: 'absolute', width: '30vw', height: '30vw', maxWidth: '350px', maxHeight: '350px', borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(34,167,107,0.1) 0%, transparent 70%)',
          bottom: '-3%', left: '-4%', animation: 'loginFloat 10s ease-in-out infinite reverse',
        }} />
        <div style={{
          position: 'absolute', width: '18vw', height: '18vw', maxWidth: '220px', maxHeight: '220px', borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(34,167,107,0.08) 0%, transparent 70%)',
          top: '38%', left: '28%', animation: 'loginFloat 6s ease-in-out infinite 2s',
        }} />

        {/* Grid mesh */}
        <div style={{
          position: 'absolute', inset: 0, opacity: 0.03,
          backgroundImage: 'linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }} />

        {/* Content — vertically centered, proportional sizing */}
        <div className={`transition-[opacity,transform] duration-1000 ${mounted ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-8'}`}
          style={{
            position: 'relative', zIndex: 10, display: 'flex', flexDirection: 'column',
            justifyContent: 'center', padding: '5vh 4vw', height: '100%', maxWidth: '520px',
          }}
        >
          {/* Logo */}
          <div style={{
            width: 'clamp(48px, 5vh, 64px)', height: 'clamp(48px, 5vh, 64px)', borderRadius: '16px',
            background: 'linear-gradient(135deg, #22a76b 0%, #16a34a 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            marginBottom: 'clamp(12px, 2vh, 24px)', boxShadow: '0 16px 36px rgba(34,167,107,0.3)',
          }}>
            <span style={{ fontSize: 'clamp(22px, 3vh, 32px)' }}>🌿</span>
          </div>

          <h1 style={{ fontSize: 'clamp(28px, 4vh, 42px)', fontWeight: '900', color: 'white', lineHeight: '1.1', marginBottom: '2px' }}>
            Vehari <span style={{ color: '#22a76b' }}>Zarai</span> Corp.
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: 'clamp(14px, 1.8vh, 18px)', fontFamily: 'serif', direction: 'rtl', marginBottom: 'clamp(4px, 0.8vh, 8px)' }}>
            وہاڑی زرعی کارپوریشن
          </p>
          <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: 'clamp(13px, 1.6vh, 16px)', lineHeight: '1.6', maxWidth: '400px', marginBottom: 'clamp(16px, 3vh, 36px)' }}>
            Your complete business management solution — track inventory, manage sales, and grow your business with ease.
          </p>

          {/* Feature cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'clamp(6px, 1vh, 12px)' }}>
            {features.map((f, i) => (
              <div key={i} className="transition-[opacity,transform] duration-700" style={{
                transitionDelay: `${(i + 1) * 150}ms`,
                opacity: mounted ? 1 : 0,
                transform: mounted ? 'translateY(0)' : 'translateY(16px)',
              }}>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 'clamp(10px, 1.2vw, 16px)',
                  padding: 'clamp(8px, 1.2vh, 14px) clamp(12px, 1.4vw, 18px)',
                  borderRadius: '12px', background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.08)', backdropFilter: 'blur(10px)',
                  transition: 'all 0.3s ease', cursor: 'default',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(34,167,107,0.1)'; e.currentTarget.style.borderColor = 'rgba(34,167,107,0.3)' }}
                onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)' }}
                >
                  <span style={{ fontSize: 'clamp(18px, 2vh, 24px)', flexShrink: 0 }}>{f.icon}</span>
                  <div>
                    <p style={{ color: 'white', fontWeight: '700', fontSize: 'clamp(12px, 1.4vh, 14px)', lineHeight: 1.3 }}>{f.title}</p>
                    <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 'clamp(10px, 1.2vh, 12px)', lineHeight: 1.3, marginTop: '1px' }}>{f.desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── Right Panel — Login Form ─── */}
      <div style={{
        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 'clamp(16px, 3vh, 48px) clamp(16px, 3vw, 48px)',
      }}>
        <div className={`transition-[opacity,transform] duration-1000 delay-300 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}
          style={{ width: '100%', maxWidth: '400px' }}
        >
          {/* Mobile Logo */}
          <div className="lg:hidden" style={{ marginBottom: '24px', textAlign: 'center' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                width: '40px', height: '40px', borderRadius: '12px',
                background: 'linear-gradient(135deg, #22a76b, #16a34a)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <span style={{ fontSize: '20px' }}>🌿</span>
              </div>
              <h1 style={{ fontSize: '20px', fontWeight: '900', color: 'white' }}>Vehari Zarai Corp.</h1>
            </div>
          </div>

          {/* Card */}
          <div style={{
            background: 'rgba(255,255,255,0.95)', backdropFilter: 'blur(20px)',
            borderRadius: '22px', border: '1px solid rgba(255,255,255,0.2)',
            boxShadow: '0 24px 48px rgba(0,0,0,0.3), 0 0 0 1px rgba(255,255,255,0.1) inset',
            padding: 'clamp(24px, 3.5vh, 40px) clamp(20px, 2.5vw, 36px)',
          }}>
            {/* Header */}
            <div style={{ textAlign: 'center', marginBottom: 'clamp(16px, 2.5vh, 28px)' }}>
              <div style={{
                width: 'clamp(40px, 5vh, 52px)', height: 'clamp(40px, 5vh, 52px)', borderRadius: '14px',
                background: 'linear-gradient(135deg, #164228 0%, #1a5035 100%)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                margin: '0 auto clamp(8px, 1.5vh, 14px)',
              }}>
                <HiOutlineLockClosed style={{ width: 'clamp(18px, 2.4vh, 24px)', height: 'clamp(18px, 2.4vh, 24px)', color: '#22a76b' }} />
              </div>
              <h2 style={{ fontSize: 'clamp(18px, 2.6vh, 24px)', fontWeight: '800', color: '#17342c', marginBottom: '4px' }}>Welcome Back, Haider!</h2>
              <p style={{ color: '#6a8178', fontSize: 'clamp(12px, 1.4vh, 14px)' }}>Sign in to manage your business</p>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'clamp(12px, 2vh, 18px)' }}>
              {/* Username */}
              <div>
                <label style={{ display: 'block', fontSize: 'clamp(11px, 1.3vh, 13px)', fontWeight: '600', color: '#17342c', marginBottom: '6px' }}>Username</label>
                <div style={{ position: 'relative' }}>
                  <HiOutlineUser style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', width: '18px', height: '18px', color: '#6a8178' }} />
                  <input
                    type="text" value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="Enter your username" autoFocus
                    style={{
                      width: '100%', padding: 'clamp(10px, 1.4vh, 14px) 14px clamp(10px, 1.4vh, 14px) 40px',
                      borderRadius: '12px', border: '2px solid #dde9d7', background: '#f3f7ef',
                      fontSize: 'clamp(12px, 1.4vh, 14px)', color: '#17342c', outline: 'none',
                      transition: 'all 0.3s ease', boxSizing: 'border-box',
                    }}
                    onFocus={e => { e.target.style.borderColor = '#22a76b'; e.target.style.boxShadow = '0 0 0 3px rgba(34,167,107,0.1)' }}
                    onBlur={e => { e.target.style.borderColor = '#dde9d7'; e.target.style.boxShadow = 'none' }}
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label style={{ display: 'block', fontSize: 'clamp(11px, 1.3vh, 13px)', fontWeight: '600', color: '#17342c', marginBottom: '6px' }}>Password</label>
                <div style={{ position: 'relative' }}>
                  <HiOutlineLockClosed style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', width: '18px', height: '18px', color: '#6a8178' }} />
                  <input
                    type={showPassword ? 'text' : 'password'} value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Enter your password"
                    style={{
                      width: '100%', padding: 'clamp(10px, 1.4vh, 14px) 44px clamp(10px, 1.4vh, 14px) 40px',
                      borderRadius: '12px', border: '2px solid #dde9d7', background: '#f3f7ef',
                      fontSize: 'clamp(12px, 1.4vh, 14px)', color: '#17342c', outline: 'none',
                      transition: 'all 0.3s ease', boxSizing: 'border-box',
                    }}
                    onFocus={e => { e.target.style.borderColor = '#22a76b'; e.target.style.boxShadow = '0 0 0 3px rgba(34,167,107,0.1)' }}
                    onBlur={e => { e.target.style.borderColor = '#dde9d7'; e.target.style.boxShadow = 'none' }}
                  />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} style={{
                    position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer', padding: '3px', color: '#6a8178',
                  }}>
                    {showPassword ? <HiOutlineEyeOff style={{ width: '18px', height: '18px' }} /> : <HiOutlineEye style={{ width: '18px', height: '18px' }} />}
                  </button>
                </div>
              </div>

              {/* Submit */}
              <button
                type="submit" disabled={loading}
                style={{
                  width: '100%', padding: 'clamp(11px, 1.6vh, 16px)', borderRadius: '12px', border: 'none',
                  background: loading ? '#6a8178' : 'linear-gradient(135deg, #164228 0%, #1a5035 100%)',
                  color: 'white', fontWeight: '700', fontSize: 'clamp(13px, 1.5vh, 15px)',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  boxShadow: '0 8px 24px rgba(22,66,40,0.3)',
                  transition: 'all 0.3s ease', transform: 'scale(1)',
                }}
                onMouseEnter={e => { if (!loading) { e.currentTarget.style.transform = 'scale(1.02)'; e.currentTarget.style.boxShadow = '0 12px 32px rgba(22,66,40,0.4)' } }}
                onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(22,66,40,0.3)' }}
              >
                {loading ? (
                  <>
                    <div style={{
                      width: '18px', height: '18px', border: '2px solid rgba(255,255,255,0.3)',
                      borderTop: '2px solid white', borderRadius: '50%', animation: 'spin 1s linear infinite',
                    }} />
                    Signing in...
                  </>
                ) : problem ? 'Try again' : 'Sign In →'}
              </button>
              {slow && <p role="status" style={{ textAlign: 'center', fontSize: '14px', color: '#17342c' }}>Server is starting, please wait</p>}
              {problem && <p role="alert" style={{ textAlign: 'center', fontSize: '14px', fontWeight: '600', color: '#dc2626' }}>{problem}</p>}
            </form>
          </div>

          <div className={`transition-[opacity,transform] duration-1000 delay-700 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
            style={{ textAlign: 'center', marginTop: 'clamp(14px, 2vh, 24px)' }}>
            <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.3)', letterSpacing: '0.5px' }}>
              © {new Date().getFullYear()} Vehari Zarai Corporation
            </p>
            <div style={{ marginTop: '6px', display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 14px', borderRadius: '20px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#22a76b', display: 'inline-block', animation: 'pulse 2s ease-in-out infinite' }} />
              <span style={{ fontSize: '10px', color: 'rgba(255,255,255,0.4)', fontWeight: '500', letterSpacing: '0.3px' }}>
                Developed by <a href="https://hamzabilal-dev.vercel.app/" target="_blank" rel="noopener noreferrer" style={{ color: '#22a76b', fontWeight: '700', textDecoration: 'none' }}>Hamza Bilal</a>
              </span>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes loginFloat {
          0%, 100% { transform: translate(0, 0) scale(1); }
          33% { transform: translate(15px, -20px) scale(1.05); }
          66% { transform: translate(-10px, 15px) scale(0.95); }
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.4; transform: scale(0.8); } }
      `}</style>
    </div>
  )
}
