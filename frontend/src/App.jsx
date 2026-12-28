import { Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'
import Login from './pages/Login.jsx'
import Layout from './components/Layout.jsx'
import { lazyPage } from './utils/lazyPage.js'

const BranchSelector = lazyPage(() => import('./pages/BranchSelector.jsx'))
const BranchSetup = lazyPage(() => import('./pages/BranchSetup.jsx'))
const Dashboard = lazyPage(() => import('./pages/Dashboard.jsx'))
const Companies = lazyPage(() => import('./pages/Companies.jsx'))
const Inventory = lazyPage(() => import('./pages/Inventory.jsx'))
const AIPrediction = lazyPage(() => import('./pages/AIPrediction.jsx'))
const Alerts = lazyPage(() => import('./pages/Alerts.jsx'))
const StockLogs = lazyPage(() => import('./pages/StockLogs.jsx'))
const Payables = lazyPage(() => import('./pages/Payables.jsx'))
const Settings = lazyPage(() => import('./pages/Settings.jsx'))
const Customers = lazyPage(() => import('./pages/Customers.jsx'))
const Sales = lazyPage(() => import('./pages/Sales.jsx'))
const Purchases = lazyPage(() => import('./pages/Purchases.jsx'))
const Accounts = lazyPage(() => import('./pages/Accounts.jsx'))
const Reports = lazyPage(() => import('./pages/Reports.jsx'))
const BranchManagement = lazyPage(() => import('./pages/BranchManagement.jsx'))

const DARK_GREEN = 'linear-gradient(135deg, #0a1f14 0%, #164228 40%, #1a5035 70%, #0e2d1b 100%)'

// Shown while the saved login is being checked, and when the check could not finish
function SplashScreen({ slow, failed, onRetry }) {
  return (
    <div style={{
      minHeight: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      background: DARK_GREEN,
    }}>
      <div style={{ animation: 'splashFadeIn 1.2s ease forwards' }}>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="120" height="120" style={{ filter: 'drop-shadow(0 8px 24px rgba(0,0,0,0.3))' }}>
          <defs>
            <linearGradient id="sbg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1a7a45"/>
              <stop offset="100%" stopColor="#0d4a2b"/>
            </linearGradient>
          </defs>
          <rect width="512" height="512" rx="100" fill="url(#sbg)"/>
          <g transform="translate(256,250)">
            <circle cx="0" cy="-10" r="155" fill="none" stroke="#fff" strokeWidth="18" opacity="0.9"/>
            <path d="M-12,160 L-12,40 Q-12,20 -12,10" stroke="#8B5E3C" strokeWidth="16" fill="none" strokeLinecap="round"/>
            <path d="M12,160 L12,40 Q12,20 12,10" stroke="#8B5E3C" strokeWidth="16" fill="none" strokeLinecap="round"/>
            <path d="M0,10 Q-60,-10 -90,-50" stroke="#7B4F32" strokeWidth="10" fill="none" strokeLinecap="round"/>
            <path d="M0,10 Q60,-10 90,-50" stroke="#7B4F32" strokeWidth="10" fill="none" strokeLinecap="round"/>
            <path d="M-5,0 Q-40,-30 -55,-70" stroke="#7B4F32" strokeWidth="8" fill="none" strokeLinecap="round"/>
            <path d="M5,0 Q40,-30 55,-70" stroke="#7B4F32" strokeWidth="8" fill="none" strokeLinecap="round"/>
            <path d="M0,-5 Q-20,-50 -35,-90" stroke="#7B4F32" strokeWidth="7" fill="none" strokeLinecap="round"/>
            <path d="M0,-5 Q20,-50 35,-90" stroke="#7B4F32" strokeWidth="7" fill="none" strokeLinecap="round"/>
            <path d="M0,-10 Q0,-60 0,-100" stroke="#7B4F32" strokeWidth="6" fill="none" strokeLinecap="round"/>
            <g fill="#4CAF50">
              <circle cx="-95" cy="-55" r="14"/><circle cx="-75" cy="-75" r="12"/><circle cx="-60" cy="-50" r="10"/>
              <circle cx="-55" cy="-80" r="13"/><circle cx="-40" cy="-95" r="11"/><circle cx="-35" cy="-65" r="10"/>
              <circle cx="-20" cy="-100" r="12"/><circle cx="-10" cy="-115" r="13"/><circle cx="0" cy="-100" r="11"/>
              <circle cx="10" cy="-115" r="13"/><circle cx="20" cy="-100" r="12"/><circle cx="35" cy="-65" r="10"/>
              <circle cx="40" cy="-95" r="11"/><circle cx="55" cy="-80" r="13"/><circle cx="60" cy="-50" r="10"/>
              <circle cx="75" cy="-75" r="12"/><circle cx="95" cy="-55" r="14"/>
            </g>
            <g fill="#66BB6A">
              <circle cx="-85" cy="-65" r="10"/><circle cx="-48" cy="-72" r="9"/><circle cx="-28" cy="-85" r="10"/>
              <circle cx="-5" cy="-108" r="9"/><circle cx="28" cy="-85" r="10"/><circle cx="48" cy="-72" r="9"/>
              <circle cx="85" cy="-65" r="10"/>
            </g>
            <g fill="#388E3C" opacity="0.7">
              <circle cx="-68" cy="-60" r="8"/><circle cx="-42" cy="-88" r="7"/><circle cx="0" cy="-95" r="8"/>
              <circle cx="42" cy="-88" r="7"/><circle cx="68" cy="-60" r="8"/>
            </g>
          </g>
        </svg>
      </div>
      <p style={{
        marginTop: '24px', fontSize: '22px', fontFamily: 'serif', color: 'rgba(255,255,255,0.85)',
        fontWeight: '600', direction: 'rtl', letterSpacing: '1px',
        animation: 'splashTextIn 1s ease 0.8s forwards', opacity: 0,
      }}>
        وہاڑی زرعی کارپوریشن
      </p>
      <div style={{
        marginTop: '6px', width: '60px', height: '2px', borderRadius: '2px',
        background: 'linear-gradient(90deg, transparent, #22a76b, transparent)',
        animation: 'splashLineIn 0.8s ease 1.4s forwards', opacity: 0,
      }} />
      <p style={{
        marginTop: '10px', fontSize: '13px', color: 'rgba(255,255,255,0.3)',
        fontWeight: '500', letterSpacing: '3px', textTransform: 'uppercase',
        animation: 'splashTextIn 1s ease 1.8s forwards', opacity: 0,
      }}>
        Vehari Zarai Corporation
      </p>
      {!failed && (
        <div style={{
          marginTop: '36px', width: '36px', height: '36px',
          border: '3px solid rgba(255,255,255,0.08)', borderTop: '3px solid #22a76b',
          borderRadius: '50%', animation: 'splashSpinIn 0.6s ease 2.2s forwards, splashSpin 1s linear 2.2s infinite',
          opacity: 0,
        }} />
      )}
      {slow && <p role="status" style={{ marginTop: '20px', padding: '0 24px', textAlign: 'center', fontSize: '15px', color: 'rgba(255,255,255,0.85)' }}>Server is starting, please wait</p>}
      {failed && (
        <div role="alert" style={{ marginTop: '32px', padding: '0 24px', textAlign: 'center' }}>
          <p style={{ fontSize: '15px', color: 'rgba(255,255,255,0.85)' }}>No internet or server is not answering</p>
          <button onClick={onRetry} style={{
            marginTop: '16px', padding: '12px 28px', borderRadius: '12px', border: 'none', cursor: 'pointer',
            background: '#22a76b', color: 'white', fontWeight: '700', fontSize: '15px',
          }}>
            Try again
          </button>
        </div>
      )}
      <style>{`
        @keyframes splashFadeIn { from { opacity: 0; transform: scale(0.85) translateY(20px); } to { opacity: 1; transform: scale(1) translateY(0); } }
        @keyframes splashTextIn { from { opacity: 0; transform: translateY(15px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes splashLineIn { from { opacity: 0; width: 0; } to { opacity: 1; width: 60px; } }
        @keyframes splashSpinIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes splashSpin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}

function ProtectedRoute({ children }) {
  const { user } = useAuth()
  return user ? children : <Navigate to="/login" replace />
}

// The branch pages have no side menu, so their loading screen fills the window
function FullPage({ children }) {
  return (
    <ProtectedRoute>
      <Suspense fallback={<div style={{ minHeight: '100vh', background: DARK_GREEN }} />}>{children}</Suspense>
    </ProtectedRoute>
  )
}

export default function App() {
  const { loading, slow, failed, retryCheck } = useAuth()

  if (loading || failed) return <SplashScreen slow={slow} failed={failed} onRetry={retryCheck} />

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/select-branch" element={<FullPage><BranchSelector /></FullPage>} />
      <Route path="/branch-setup" element={<FullPage><BranchSetup /></FullPage>} />
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route index element={<Dashboard />} />
        <Route path="companies" element={<Companies />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="stock-logs" element={<StockLogs />} />
        <Route path="purchases" element={<Purchases />} />
        <Route path="customers" element={<Customers />} />
        <Route path="sales" element={<Sales />} />
        <Route path="accounts" element={<Accounts />} />
        <Route path="payables" element={<Payables />} />
        <Route path="reports" element={<Reports />} />
        <Route path="branches" element={<BranchManagement />} />
        <Route path="ai-prediction" element={<AIPrediction />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
