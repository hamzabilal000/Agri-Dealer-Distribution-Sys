import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { HiOutlineShoppingCart, HiOutlineCube, HiOutlineUsers, HiOutlineCash, HiOutlineTrendingUp, HiOutlineBell, HiOutlineOfficeBuilding, HiOutlineExclamation, HiOutlineClock, HiOutlineChartBar, HiOutlineDocumentText, HiOutlineCreditCard, HiOutlineLightningBolt, HiOutlineBookOpen, HiOutlineSwitchHorizontal, HiOutlineArrowRight, HiOutlineRefresh } from 'react-icons/hi'
import api from '../services/api.js'

const fmt = (val) => {
  const n = Number(val) || 0
  if (n >= 10000000) return `₨${(n / 10000000).toFixed(1)}Cr`
  if (n >= 100000) return `₨${(n / 100000).toFixed(1)}L`
  if (n >= 1000) return `₨${(n / 1000).toFixed(1)}K`
  return `₨${n.toLocaleString()}`
}

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [mounted, setMounted] = useState(false)
  const navigate = useNavigate()

  // Get selected branch
  const branch = (() => {
    try { return JSON.parse(localStorage.getItem('selectedBranch')) } catch { return null }
  })()

  useEffect(() => {
    api.get('/dashboard/stats').then(r => setStats(r.data.stats)).catch(() => {}).finally(() => setLoading(false))
    setTimeout(() => setMounted(true), 100)
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-gv-primary border-t-transparent" />
      </div>
    )
  }

  // Quick action cards — dealer-friendly names
  const quickActions = [
    { to: '/sales', icon: '🛒', label: 'Make a Sale', desc: 'Create a new invoice', color: 'linear-gradient(135deg, #059669 0%, #047857 100%)', shadow: 'rgba(5,150,105,0.3)' },
    { to: '/purchases', icon: '📦', label: 'New Purchase', desc: 'Record a purchase', color: 'linear-gradient(135deg, #0891b2 0%, #0e7490 100%)', shadow: 'rgba(8,145,178,0.3)' },
    { to: '/inventory', icon: '📋', label: 'Check Stock', desc: 'View your inventory', color: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)', shadow: 'rgba(124,58,237,0.3)' },
    { to: '/accounts', icon: '💰', label: 'Collect Money', desc: 'Receive from customers', color: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)', shadow: 'rgba(225,29,72,0.3)' },
  ]

  // Summary stat cards
  const summaryCards = [
    { icon: HiOutlineTrendingUp, label: "Today's Sales", value: fmt(stats?.todaySales), sub: `${stats?.todaySalesCount || 0} invoices`, color: '#059669', bg: '#dcfce7' },
    { icon: HiOutlineCash, label: "Cash Collected Today", value: fmt(stats?.todayCashCollected), sub: 'from sales', color: '#0891b2', bg: '#cffafe' },
    { icon: HiOutlineUsers, label: "Money to Receive", value: fmt(stats?.totalReceivable), sub: `${stats?.receivableCustomerCount || 0} customers owe`, color: '#dc2626', bg: '#fef2f2', link: '/accounts' },
    { icon: HiOutlineCreditCard, label: "Money to Pay", value: fmt(stats?.pendingPayables), sub: 'to companies', color: '#ea580c', bg: '#fff7ed', link: '/payables' },
    { icon: HiOutlineCube, label: "Total Products", value: stats?.totalProducts || 0, sub: 'in stock', color: '#7c3aed', bg: '#f5f3ff', link: '/inventory' },
    { icon: HiOutlineChartBar, label: "Stock Value", value: fmt(stats?.totalStockValue), sub: 'total worth', color: '#164228', bg: '#f0f7f4' },
  ]

  // Alert cards
  const alertCards = [
    { icon: HiOutlineExclamation, label: 'Low Stock Items', value: stats?.lowStockCount || 0, color: '#f59e0b', bg: '#fffbeb', link: '/inventory?lowStock=true' },
    { icon: HiOutlineClock, label: 'Expiring Soon', value: stats?.expiringSoonCount || 0, color: '#ea580c', bg: '#fff7ed', link: '/alerts' },
    { icon: HiOutlineCube, label: 'Expired Items', value: stats?.expiredCount || 0, color: '#dc2626', bg: '#fef2f2', link: '/alerts' },
    { icon: HiOutlineBell, label: 'New Alerts', value: stats?.unreadNotifications || 0, color: '#2563eb', bg: '#eff6ff', link: '/alerts' },
  ]

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      {/* Header with Branch Info */}
      <div className={`transition-[opacity,transform] duration-700 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}
        style={{ marginBottom: '28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', outline: 'none', border: 'none' }}
      >
        <div>
          <h1 className="mobile-welcome" style={{ fontSize: '28px', fontWeight: '900', color: '#17342c', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '32px', display: 'inline-block', animation: 'waveHand 1.8s ease-in-out infinite' }}>👋</span>
            <span>Welcome back, <span style={{ color: '#22a76b', animation: 'fadeSlideIn 0.8s ease forwards' }}>Haider</span>!</span>
          </h1>
          <p style={{ color: '#6a8178', fontSize: '14px' }}>
            Here's what's happening in your business today
            {branch && <span style={{ marginLeft: '8px', padding: '2px 10px', borderRadius: '6px', background: '#dcfce7', color: '#15803d', fontSize: '12px', fontWeight: '600' }}>📍 {branch.name}</span>}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {branch && (
            <button onClick={() => navigate('/select-branch')} style={{
              padding: '10px 16px', borderRadius: '12px', border: '1.5px solid #dde9d7',
              background: 'white', fontSize: '13px', fontWeight: '600', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: '6px', color: '#17342c',
              transition: 'all 0.2s',
            }}>
              <HiOutlineSwitchHorizontal style={{ width: '16px', height: '16px' }} />
              Switch Branch
            </button>
          )}
        </div>
      </div>

      {/* Quick Actions — Big Beautiful Cards */}
      <div className={`transition-[opacity,transform] duration-700 delay-100 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
        style={{ marginBottom: '28px' }}
      >
        <h2 style={{ fontSize: '16px', fontWeight: '700', color: '#17342c', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          ⚡ Quick Actions
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: '14px' }}>
          {quickActions.map((action, i) => (
            <Link key={action.to} to={action.to} style={{
              textDecoration: 'none', padding: '22px', borderRadius: '18px',
              background: action.color, color: 'white',
              boxShadow: `0 8px 24px ${action.shadow}`,
              transition: 'all 0.3s ease', transform: 'scale(1)', cursor: 'pointer',
              display: 'block',
            }}
            onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.03) translateY(-2px)'; e.currentTarget.style.boxShadow = `0 16px 40px ${action.shadow}` }}
            onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = `0 8px 24px ${action.shadow}` }}
            >
              <span style={{ fontSize: '32px', display: 'block', marginBottom: '12px' }}>{action.icon}</span>
              <h3 style={{ fontSize: '18px', fontWeight: '800', marginBottom: '4px' }}>{action.label}</h3>
              <p style={{ fontSize: '13px', opacity: 0.8, margin: 0 }}>{action.desc}</p>
              <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '13px', fontWeight: '600', opacity: 0.9 }}>
                Go <HiOutlineArrowRight style={{ width: '14px', height: '14px' }} />
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Summary Stats */}
      <div className={`transition-[opacity,transform] duration-700 delay-200 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
        style={{ marginBottom: '28px' }}
      >
        <h2 style={{ fontSize: '16px', fontWeight: '700', color: '#17342c', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          📊 Business Overview
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(160px, 100%), 1fr))', gap: '12px' }}>
          {summaryCards.map((card, i) => {
            const Wrapper = card.link ? Link : 'div'
            return (
              <Wrapper key={i} to={card.link} style={{
                textDecoration: 'none', padding: '18px', borderRadius: '16px',
                background: 'white', border: '1px solid #dde9d7',
                transition: 'all 0.3s ease', cursor: card.link ? 'pointer' : 'default',
                display: 'block',
              }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(0,0,0,0.08)' }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none' }}
              >
                <div style={{
                  width: '40px', height: '40px', borderRadius: '12px',
                  background: card.bg, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  marginBottom: '12px',
                }}>
                  <card.icon style={{ width: '20px', height: '20px', color: card.color }} />
                </div>
                <p style={{ fontSize: '11px', fontWeight: '600', color: '#6a8178', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>{card.label}</p>
                <p style={{ fontSize: '22px', fontWeight: '900', color: '#17342c', marginBottom: '2px', lineHeight: 1.2 }}>{card.value}</p>
                <p style={{ fontSize: '12px', color: '#6a8178', margin: 0 }}>{card.sub}</p>
              </Wrapper>
            )
          })}
        </div>
      </div>

      {/* Alerts Row */}
      {(stats?.lowStockCount > 0 || stats?.expiringSoonCount > 0 || stats?.expiredCount > 0 || stats?.unreadNotifications > 0) && (
        <div className={`transition-[opacity,transform] duration-700 delay-300 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
          style={{ marginBottom: '28px' }}
        >
          <h2 style={{ fontSize: '16px', fontWeight: '700', color: '#17342c', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            🔔 Needs Attention
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))', gap: '12px' }}>
            {alertCards.filter(c => c.value > 0).map((card, i) => (
              <Link key={i} to={card.link} style={{
                textDecoration: 'none', padding: '16px', borderRadius: '14px',
                background: card.bg, border: `1px solid ${card.color}20`,
                transition: 'all 0.3s ease', display: 'flex', alignItems: 'center', gap: '14px',
              }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 6px 16px rgba(0,0,0,0.06)' }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none' }}
              >
                <div style={{
                  width: '42px', height: '42px', borderRadius: '12px',
                  background: `${card.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  <card.icon style={{ width: '20px', height: '20px', color: card.color }} />
                </div>
                <div>
                  <p style={{ fontSize: '20px', fontWeight: '900', color: card.color, marginBottom: '2px', lineHeight: 1 }}>{card.value}</p>
                  <p style={{ fontSize: '11px', fontWeight: '600', color: '#6a8178', margin: 0 }}>{card.label}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Two Column: Top Owing + Recent Sales */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))', gap: '20px', marginBottom: '28px' }}>
        {/* Top Owing Customers */}
        {stats?.topOwingCustomers?.length > 0 && (
          <div className={`transition-[opacity,transform] duration-700 delay-400 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
            style={{
              background: 'white', borderRadius: '18px', border: '1px solid #dde9d7',
              overflow: 'hidden',
            }}
          >
            <div style={{
              padding: '16px 20px', borderBottom: '1px solid #dde9d7',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            }}>
              <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#17342c', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '16px' }}>💸</span> Money to Receive
              </h3>
              <Link to="/accounts" style={{
                fontSize: '12px', fontWeight: '600', color: '#22a76b', textDecoration: 'none',
                display: 'flex', alignItems: 'center', gap: '4px',
              }}>
                View All <HiOutlineArrowRight style={{ width: '12px', height: '12px' }} />
              </Link>
            </div>
            <div>
              {stats.topOwingCustomers.map((c, i) => (
                <div key={c._id} style={{
                  padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  borderBottom: i < stats.topOwingCustomers.length - 1 ? '1px solid #f3f7ef' : 'none',
                  transition: 'background 0.2s',
                }}
                onMouseEnter={e => e.currentTarget.style.background = '#f8faf5'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '36px', height: '36px', borderRadius: '10px',
                      background: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: '700', fontSize: '12px', color: '#dc2626',
                    }}>{c.name?.[0]?.toUpperCase()}</div>
                    <div>
                      <p style={{ fontWeight: '700', fontSize: '13px', color: '#17342c', marginBottom: '2px' }}>{c.name}</p>
                      <p style={{ fontSize: '11px', color: '#6a8178', margin: 0 }}>{c.phone || 'No phone'}</p>
                    </div>
                  </div>
                  <p style={{ fontWeight: '800', fontSize: '14px', color: '#dc2626' }}>{fmt(c.outstandingBalance)}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent Sales */}
        {stats?.recentSales?.length > 0 && (
          <div className={`transition-[opacity,transform] duration-700 delay-500 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
            style={{
              background: 'white', borderRadius: '18px', border: '1px solid #dde9d7',
              overflow: 'hidden',
            }}
          >
            <div style={{
              padding: '16px 20px', borderBottom: '1px solid #dde9d7',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            }}>
              <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#17342c', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '16px' }}>🧾</span> Recent Sales
              </h3>
              <Link to="/sales" style={{
                fontSize: '12px', fontWeight: '600', color: '#22a76b', textDecoration: 'none',
                display: 'flex', alignItems: 'center', gap: '4px',
              }}>
                View All <HiOutlineArrowRight style={{ width: '12px', height: '12px' }} />
              </Link>
            </div>
            <div>
              {stats.recentSales.map((s, i) => (
                <div key={s._id} style={{
                  padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  borderBottom: i < stats.recentSales.length - 1 ? '1px solid #f3f7ef' : 'none',
                  transition: 'background 0.2s',
                }}
                onMouseEnter={e => e.currentTarget.style.background = '#f8faf5'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '36px', height: '36px', borderRadius: '10px',
                      background: s.status === 'paid' ? '#dcfce7' : s.status === 'credit' ? '#fef2f2' : '#fef3c7',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '12px',
                    }}>{s.status === 'paid' ? '✅' : s.status === 'credit' ? '⏳' : '🔸'}</div>
                    <div>
                      <p style={{ fontWeight: '700', fontSize: '13px', color: '#17342c', marginBottom: '2px' }}>{s.customerName}</p>
                      <p style={{ fontSize: '11px', color: '#6a8178', margin: 0 }}>{s.invoiceNumber} · {new Date(s.saleDate).toLocaleDateString()}</p>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p style={{ fontWeight: '800', fontSize: '14px', color: '#17342c' }}>{fmt(s.totalAmount)}</p>
                    <span style={{
                      fontSize: '10px', fontWeight: '700',
                      padding: '2px 6px', borderRadius: '4px',
                      background: s.status === 'paid' ? '#dcfce7' : s.status === 'credit' ? '#fef2f2' : '#fef3c7',
                      color: s.status === 'paid' ? '#15803d' : s.status === 'credit' ? '#dc2626' : '#b45309',
                      textTransform: 'uppercase',
                    }}>{s.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* More Tools */}
      <div className={`transition-[opacity,transform] duration-700 delay-500 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
        style={{ marginBottom: '32px' }}
      >
        <h2 style={{ fontSize: '16px', fontWeight: '700', color: '#17342c', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          🛠️ More Tools
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))', gap: '10px' }}>
          {[
            { to: '/companies', icon: HiOutlineOfficeBuilding, label: 'Companies', color: '#164228' },
            { to: '/customers', icon: HiOutlineUsers, label: 'Customers', color: '#0891b2' },
            { to: '/reports', icon: HiOutlineChartBar, label: 'Reports', color: '#7c3aed' },
            { to: '/accounts', icon: HiOutlineBookOpen, label: 'Accounts', color: '#ea580c' },
            { to: '/ai-prediction', icon: HiOutlineLightningBolt, label: 'AI Help', color: '#059669' },
            { to: '/branches', icon: HiOutlineSwitchHorizontal, label: 'Branches', color: '#2563eb' },
          ].map(tool => (
            <Link key={tool.to} to={tool.to} style={{
              textDecoration: 'none', padding: '14px 16px', borderRadius: '14px',
              background: 'white', border: '1px solid #dde9d7',
              display: 'flex', alignItems: 'center', gap: '10px',
              transition: 'all 0.3s ease', cursor: 'pointer',
            }}
            onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 6px 16px rgba(0,0,0,0.06)'; e.currentTarget.style.borderColor = '#22a76b' }}
            onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.borderColor = '#dde9d7' }}
            >
              <div style={{
                width: '36px', height: '36px', borderRadius: '10px',
                background: `${tool.color}10`, display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0,
              }}>
                <tool.icon style={{ width: '18px', height: '18px', color: tool.color }} />
              </div>
              <span style={{ fontSize: '13px', fontWeight: '700', color: '#17342c' }}>{tool.label}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* Recent Activity (old) */}
      {stats?.recentActivity?.length > 0 && (
        <div className={`transition-[opacity,transform] duration-700 delay-600 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <h2 style={{ fontSize: '16px', fontWeight: '700', color: '#17342c', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            📝 Recent Stock Activity
          </h2>
          <div style={{ background: 'white', borderRadius: '18px', border: '1px solid #dde9d7', overflow: 'hidden' }}>
            {stats.recentActivity.map((log, i) => (
              <div key={i} style={{
                padding: '12px 20px', display: 'flex', alignItems: 'center', gap: '14px',
                borderBottom: i < stats.recentActivity.length - 1 ? '1px solid #f3f7ef' : 'none',
                transition: 'background 0.2s',
              }}
              onMouseEnter={e => e.currentTarget.style.background = '#f8faf5'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <div style={{
                  width: '38px', height: '38px', borderRadius: '10px',
                  background: log.type === 'IN' ? '#dcfce7' : log.type === 'OUT' ? '#fef2f2' : '#fef3c7',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: '800', fontSize: '11px', flexShrink: 0,
                  color: log.type === 'IN' ? '#15803d' : log.type === 'OUT' ? '#dc2626' : '#b45309',
                }}>{log.type}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontWeight: '600', fontSize: '13px', color: '#17342c', marginBottom: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{log.productName}</p>
                  <p style={{ fontSize: '11px', color: '#6a8178', margin: 0 }}>{log.companyName} · {log.reason || 'No reason'}</p>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <p style={{ fontWeight: '700', fontSize: '13px', color: '#17342c' }}>{log.quantity} units</p>
                  <p style={{ fontSize: '11px', color: '#6a8178', margin: 0 }}>{new Date(log.createdAt).toLocaleDateString()}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Developer Credit */}
      <div className={`transition-[opacity,transform] duration-1000 delay-700 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
        style={{ textAlign: 'center', marginTop: '48px', marginBottom: '8px' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '6px 18px', borderRadius: '24px', background: 'linear-gradient(135deg, rgba(22,66,40,0.04), rgba(34,167,107,0.06))', border: '1px solid #dde9d7' }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#22a76b', display: 'inline-block', animation: 'devPulse 2s ease-in-out infinite' }} />
          <span style={{ fontSize: '11px', color: '#6a8178', fontWeight: '500', letterSpacing: '0.3px' }}>
            Developed by <a href="https://hamzabilal-dev.vercel.app/" target="_blank" rel="noopener noreferrer" style={{ color: '#17342c', fontWeight: '700', textDecoration: 'none' }}>Hamza Bilal</a>
          </span>
        </div>
      </div>

      <style>{`
        @keyframes devPulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.4; transform: scale(0.8); } }
        @media (max-width: 480px) {
          .mobile-welcome { font-size: 20px !important; gap: 8px !important; }
          .mobile-welcome span:first-child { font-size: 26px !important; }
        }
        @keyframes waveHand {
          0%, 60%, 100% { transform: rotate(0deg); }
          10%, 30% { transform: rotate(20deg); }
          20%, 40% { transform: rotate(-10deg); }
        }
        @keyframes fadeSlideIn {
          from { opacity: 0; transform: translateX(-8px); }
          to { opacity: 1; transform: translateX(0); }
        }
      `}</style>
    </div>
  )
}
