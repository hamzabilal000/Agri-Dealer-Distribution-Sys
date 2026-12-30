import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { Suspense, useState, useEffect, useRef } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { HiOutlineHome, HiOutlineOfficeBuilding, HiOutlineCube, HiOutlineLightningBolt, HiOutlineBell, HiOutlineLogout, HiOutlineMenu, HiOutlineCog, HiOutlineShoppingCart, HiOutlineUsers, HiOutlineCash, HiOutlineChartBar, HiOutlineClipboardList, HiOutlineCreditCard, HiOutlineDocumentText, HiOutlineBookOpen, HiOutlineSwitchHorizontal, HiOutlineX, HiChevronLeft } from 'react-icons/hi'
import api from '../services/api.js'
import PageLoading from './PageLoading.jsx'
import { usePhoneTables } from '../utils/usePhoneTables.js'
import { loadOtherPages } from '../utils/lazyPage.js'
import { useNewVersion } from '../utils/useNewVersion.js'

const navGroups = [
  { items: [{ to: '/', icon: HiOutlineHome, label: 'Home', end: true }] },
  {
    title: 'DAILY TASKS', items: [
      { to: '/sales', icon: HiOutlineDocumentText, label: 'Make a Sale' },
      { to: '/purchases', icon: HiOutlineShoppingCart, label: 'New Purchase' },
      { to: '/customers', icon: HiOutlineUsers, label: 'Customers' },
      { to: '/ai-prediction', icon: HiOutlineLightningBolt, label: 'AI Help' },
    ]
  },
  {
    title: 'STOCK', items: [
      { to: '/inventory', icon: HiOutlineCube, label: 'Check Stock' },
      { to: '/stock-logs', icon: HiOutlineClipboardList, label: 'Stock History' },
    ]
  },
  {
    title: 'MONEY', items: [
      { to: '/accounts', icon: HiOutlineBookOpen, label: 'Money In/Out' },
      { to: '/payables', icon: HiOutlineCreditCard, label: 'Bills to Pay' },
    ]
  },
  {
    title: 'MORE', items: [
      { to: '/companies', icon: HiOutlineOfficeBuilding, label: 'Companies' },
      { to: '/reports', icon: HiOutlineChartBar, label: 'Reports' },
    ]
  },
  {
    title: 'SETTINGS', items: [
      { to: '/branches', icon: HiOutlineSwitchHorizontal, label: 'Branches' },
      { to: '/alerts', icon: HiOutlineBell, label: 'Alerts' },
      { to: '/settings', icon: HiOutlineCog, label: 'Settings' },
    ]
  },
]

// The pages used all day, always at the thumb on a phone
const phoneBar = [
  { to: '/', icon: HiOutlineHome, label: 'Home', end: true },
  { to: '/sales', icon: HiOutlineDocumentText, label: 'Sale' },
  { to: '/inventory', icon: HiOutlineCube, label: 'Stock' },
  { to: '/accounts', icon: HiOutlineCash, label: 'Money' },
  { to: '/ai-prediction', icon: HiOutlineLightningBolt, label: 'AI Help' },
]

// The small menu shows only the icons. It is for computers; on a phone the menu is hidden anyway.
// Every icon stands 32px from the left in both sizes, so only the words come and go. See .menu-* in index.css.
const SMALL = 'smallMenu'
const savedSmall = () => { try { return localStorage.getItem(SMALL) } catch { return null } }

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const chatPage = pathname === '/ai-prediction' // the chat fills the screen, so no footer there
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [small, setSmall] = useState(() => savedSmall() === '1')
  const [newButton, setNewButton] = useState(() => savedSmall() === null) // never pressed here yet: it shows itself
  const [unread, setUnread] = useState(0)

  const mainRef = useRef(null)
  usePhoneTables(mainRef)
  useNewVersion(pathname)
  useEffect(() => loadOtherPages(), [])

  const toggleSmall = () => {
    setSmall(!small)
    setNewButton(false)
    try { localStorage.setItem(SMALL, small ? '0' : '1') } catch { /* storage is blocked: it works until the next refresh */ }
  }

  // Get selected branch
  const branch = (() => {
    try { return JSON.parse(localStorage.getItem('selectedBranch')) } catch { return null }
  })()

  useEffect(() => {
    api.get('/notifications?unreadOnly=true').then(r => setUnread(r.data.unreadCount || 0)).catch(() => {})
    const interval = setInterval(() => {
      api.get('/notifications?unreadOnly=true').then(r => setUnread(r.data.unreadCount || 0)).catch(() => {})
    }, 30000)
    return () => clearInterval(interval)
  }, [])

  const handleLogout = async () => { await logout(); navigate('/login') }

  return (
    <div className="flex h-dvh overflow-hidden bg-gv-bg">
      {/* Sidebar */}
      <aside id="menu" className={`fixed inset-y-0 left-0 z-50 w-60 flex-shrink-0 bg-gv-primary transform transition-[transform,width] duration-300 ease-in-out lg:translate-x-0 lg:relative lg:inset-auto ${small ? 'menu-small lg:w-16' : ''} ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex flex-col h-full overflow-hidden">
          {/* Brand */}
          <div className="px-3.5 py-3.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <div style={{
                width: '36px', height: '36px', borderRadius: '10px', flexShrink: 0,
                background: 'linear-gradient(135deg, #22a76b, #16a34a)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <span style={{ fontSize: '18px' }}>🌿</span>
              </div>
              <div className="menu-word">
                <h1 style={{ color: 'white', fontWeight: '800', fontSize: '13px', lineHeight: '1.2', whiteSpace: 'nowrap' }}>Vehari Zarai Corp.</h1>
                <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '10px', fontFamily: 'serif', direction: 'rtl' }}>وہاڑی زرعی کارپوریشن</p>
              </div>
              <button type="button" onClick={() => setSidebarOpen(false)} aria-label="Close menu" className="lg:hidden ml-auto -mr-2 p-2 rounded-lg text-white/70 hover:bg-white/10 hover:text-white transition-colors"><HiOutlineX className="w-5 h-5" /></button>
            </div>
            {/* Branch Badge */}
            {branch && (
              <button
                onClick={() => navigate('/select-branch')}
                title={small ? `Branch: ${branch.name}` : undefined}
                aria-label={`Branch: ${branch.name}`}
                style={{
                  width: '100%', padding: '8px 9px', overflow: 'hidden', borderRadius: '8px',
                  background: 'rgba(34,167,107,0.15)', border: '1px solid rgba(34,167,107,0.2)',
                  display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(34,167,107,0.25)'}
                onMouseLeave={e => e.currentTarget.style.background = 'rgba(34,167,107,0.15)'}
              >
                <span style={{ fontSize: '14px' }}>🏢</span>
                <span className="menu-word" style={{ flex: 1, minWidth: 0, textAlign: 'left', fontSize: '11px', fontWeight: '600', color: '#22a76b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {branch.name}
                </span>
                <HiOutlineSwitchHorizontal className="menu-word" style={{ width: '12px', height: '12px', color: 'rgba(34,167,107,0.6)', flexShrink: 0 }} />
              </button>
            )}
          </div>

          {/* Nav */}
          <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto overflow-x-hidden scrollbar-thin">
            {navGroups.map((group, gi) => (
              <div key={gi} className={group.title ? 'mt-3' : ''}>
                {group.title && <p className="menu-title px-4 py-1.5 text-[9px] font-bold text-white/30 tracking-[0.15em] uppercase"><span className="menu-word">{group.title}</span></p>}
                {group.items.map(({ to, icon: Icon, label, end }) => (
                  <NavLink key={to} to={to} end={end} onClick={() => setSidebarOpen(false)} title={small ? label : undefined}
                    className={({ isActive }) => `relative flex items-center gap-2.5 px-4 py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 ${isActive ? 'bg-white/15 text-white shadow-sm' : 'text-white/60 hover:bg-white/8 hover:text-white'}`}>
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span className="menu-word">{label}</span>
                    {label === 'Alerts' && unread > 0 && <span className={`ml-auto bg-red-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full ${small ? 'lg:absolute lg:-top-0.5 lg:left-7' : ''}`}>{unread}</span>}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>

          {/* User */}
          <div className="p-2 border-t border-white/10">
            <NavLink to="/settings" onClick={() => setSidebarOpen(false)} title={small ? 'My account' : undefined} className="flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-white/8 transition-colors">
              <div className="w-8 h-8 flex-shrink-0 rounded-full bg-gv-accent/30 flex items-center justify-center"><span className="text-white font-bold text-xs">{user?.username?.[0]?.toUpperCase() || 'H'}</span></div>
              <div className="menu-word flex-1 min-w-0"><p className="text-white text-xs font-semibold truncate">Haider</p><p className="text-white/40 text-[10px] truncate">@{user?.username || 'haider'}</p></div>
            </NavLink>
            <button onClick={handleLogout} title={small ? 'Logout' : undefined} className="flex items-center gap-2.5 w-full px-4 py-2 mt-1 rounded-lg text-red-300 hover:bg-red-500/20 hover:text-red-200 transition-colors text-xs font-semibold">
              <HiOutlineLogout className="w-4 h-4 flex-shrink-0" /><span className="menu-word">Logout</span>
            </button>
            <div className="menu-word" style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.07)', textAlign: 'center' }}>
              <p style={{ fontSize: '9px', color: 'rgba(255,255,255,0.18)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                Product of <a href="https://hamzabilal-dev.vercel.app/" target="_blank" rel="noopener noreferrer" style={{ color: 'rgba(34,167,107,0.7)', fontWeight: '700', letterSpacing: '0.05em', textDecoration: 'none' }}>Hamza Bilal</a>
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Overlay */}
      {sidebarOpen && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-xl border-b border-gv-border px-4 sm:px-6 py-2 lg:py-3 flex items-center justify-between">
          <button type="button" onClick={() => setSidebarOpen(true)} aria-controls="menu" aria-label="Menu" className="lg:hidden p-2 rounded-lg hover:bg-gv-bg transition-colors"><HiOutlineMenu className="w-6 h-6" /></button>
          {/* On a computer the same place has the round button for the menu size */}
          <button type="button" onClick={toggleSmall} aria-controls="menu" aria-expanded={!small} aria-label={small ? 'Show the full menu' : 'Make the menu small'}
            className={`round-button menu-button hidden lg:flex ${newButton ? 'menu-button-new' : ''}`}>
            <HiChevronLeft className="w-5 h-5" />
            <span aria-hidden="true" className="menu-button-name">{small ? 'Open menu' : 'Close menu'}</span>
          </button>
          <div className="flex items-center gap-3 ml-auto">
            {branch && (
              <span style={{
                padding: '4px 12px', borderRadius: '8px', fontSize: '12px',
                fontWeight: '600', background: '#dcfce7', color: '#15803d',
                display: 'none',
              }} className="lg:inline-flex items-center gap-1">
                📍 {branch.name}
              </span>
            )}
            <NavLink to="/alerts" aria-label={unread > 0 ? `Alerts: ${unread} new` : 'Alerts'} className="round-button relative flex">
              <HiOutlineBell className="w-5 h-5" />
              {unread > 0 && <span key={unread} className="badge-pop absolute -top-0.5 -right-0.5 w-5 h-5 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">{unread > 9 ? '9+' : unread}</span>}
            </NavLink>
          </div>
        </header>
        <main id="main-content" ref={mainRef} className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto">
          {/* The key shows the placeholder at once on every menu click. Without it the old page stays until the new file is here. */}
          <Suspense key={pathname} fallback={<PageLoading />}><Outlet /></Suspense>
          {!chatPage && <footer style={{ marginTop: '40px', paddingTop: '20px', borderTop: '1px solid #dde9d7', textAlign: 'center', paddingBottom: '16px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', padding: '8px 20px', borderRadius: '24px', background: 'linear-gradient(135deg, rgba(22,66,40,0.03), rgba(34,167,107,0.06))', border: '1px solid #dde9d7' }}>
              <span style={{ fontSize: '14px' }}>🌿</span>
              <span style={{ fontSize: '12px', color: '#17342c', fontWeight: '700' }}>Vehari Zarai Corporation</span>
              <span style={{ color: '#dde9d7' }}>·</span>
              <span style={{ fontSize: '13px', fontFamily: 'serif', color: '#22a76b', fontWeight: '600' }}>وہاڑی زرعی کارپوریشن</span>
            </div>
          </footer>}
        </main>
        {/* Bottom bar, only on a phone or a narrow window */}
        <nav aria-label="Main pages" className="phone-bar lg:hidden grid grid-cols-5 border-t border-gv-border bg-white">
          {phoneBar.map(({ to, icon: Icon, label, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold ${isActive ? 'text-gv-accent' : 'text-gv-muted'}`}>
              {({ isActive }) => <><span className={`flex items-center justify-center w-12 h-6 rounded-full transition-colors duration-200 ${isActive ? 'bg-gv-accent/15' : ''}`}><Icon className="w-5 h-5" /></span>{label}</>}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
