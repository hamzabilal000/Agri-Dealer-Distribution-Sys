import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { HiOutlineShoppingCart, HiOutlineCube, HiOutlineUsers, HiOutlineCash, HiOutlineTrendingUp, HiOutlineBell, HiOutlineOfficeBuilding, HiOutlineExclamation, HiOutlineClock, HiOutlineChartBar, HiOutlineDocumentText, HiOutlineCreditCard, HiOutlineLightningBolt, HiOutlineBookOpen, HiOutlineSwitchHorizontal, HiOutlineArrowRight } from 'react-icons/hi'
import api, { ONE_MINUTE } from '../services/api.js'
import { showDate } from '../utils/date.js'
import CountUp from '../components/CountUp.jsx'

// The exact amount, and only very large ones in lakh and crore
const money = (value) => {
  const n = Math.round(Number(value) || 0)
  if (n >= 10000000) return `₨${(n / 10000000).toFixed(2)} Cr`
  if (n >= 1000000) return `₨${(n / 100000).toFixed(1)} L`
  return `₨${n.toLocaleString()}`
}
const count = (value) => Math.round(value).toLocaleString()

const QUICK = [
  { to: '/sales', icon: HiOutlineDocumentText, label: 'Make a Sale', desc: 'Create a new bill', color: 'from-emerald-600 to-emerald-800' },
  { to: '/purchases', icon: HiOutlineShoppingCart, label: 'New Purchase', desc: 'Stock from a company', color: 'from-cyan-600 to-cyan-800' },
  { to: '/inventory', icon: HiOutlineCube, label: 'Check Stock', desc: 'Find a product', color: 'from-violet-600 to-violet-800' },
  { to: '/accounts', icon: HiOutlineCash, label: 'Collect Money', desc: 'Udhaar from customers', color: 'from-rose-600 to-rose-800' },
]

const TOOLS = [
  { to: '/ai-prediction', icon: HiOutlineLightningBolt, label: 'AI Help' },
  { to: '/customers', icon: HiOutlineUsers, label: 'Customers' },
  { to: '/companies', icon: HiOutlineOfficeBuilding, label: 'Companies' },
  { to: '/reports', icon: HiOutlineChartBar, label: 'Reports' },
  { to: '/accounts', icon: HiOutlineBookOpen, label: 'Accounts' },
  { to: '/branches', icon: HiOutlineSwitchHorizontal, label: 'Branches' },
]

const STATUS = { paid: 'bg-emerald-100 text-emerald-700', credit: 'bg-red-100 text-red-700' }
const MOVE = { IN: 'bg-emerald-100 text-emerald-700', OUT: 'bg-red-100 text-red-700' }
const OTHER = 'bg-amber-100 text-amber-700'

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    api.get('/dashboard/stats', ONE_MINUTE).then((r) => { setStats(r.data.stats); setFailed(false) }).catch(() => setFailed(true))
  }, [])
  useEffect(() => { load() }, [load])

  const branch = (() => { try { return JSON.parse(localStorage.getItem('selectedBranch')) } catch { return null } })()
  const s = stats || {}

  const numbers = [
    { icon: HiOutlineTrendingUp, label: "Today's sales", value: s.todaySales, show: money, sub: s.todaySalesCount === 1 ? '1 bill' : `${s.todaySalesCount || 0} bills`, color: 'text-emerald-600 bg-emerald-50', to: '/sales' },
    { icon: HiOutlineCash, label: 'Cash collected today', value: s.todayCashCollected, show: money, sub: 'from sales', color: 'text-cyan-600 bg-cyan-50', to: '/accounts' },
    { icon: HiOutlineUsers, label: 'Money to receive', value: s.totalReceivable, show: money, sub: s.receivableCustomerCount === 1 ? '1 customer owes' : `${s.receivableCustomerCount || 0} customers owe`, color: 'text-red-600 bg-red-50', to: '/accounts' },
    { icon: HiOutlineCreditCard, label: 'Money to pay', value: s.pendingPayables, show: money, sub: 'to companies', color: 'text-orange-600 bg-orange-50', to: '/payables' },
    { icon: HiOutlineCube, label: 'Products', value: s.totalProducts, show: count, sub: 'in the list', color: 'text-violet-600 bg-violet-50', to: '/inventory' },
    { icon: HiOutlineChartBar, label: 'Stock value', value: s.totalStockValue, show: money, sub: 'total worth', color: 'text-gv-primary bg-gv-primary/5', to: '/reports' },
  ]
  const alerts = [
    { icon: HiOutlineExclamation, label: 'Low stock', value: s.lowStockCount, color: 'text-amber-600 bg-amber-50 border-amber-200', to: '/alerts' },
    { icon: HiOutlineClock, label: 'Expiring soon', value: s.expiringSoonCount, color: 'text-orange-600 bg-orange-50 border-orange-200', to: '/alerts' },
    { icon: HiOutlineCube, label: 'Expired', value: s.expiredCount, color: 'text-red-600 bg-red-50 border-red-200', to: '/alerts' },
    { icon: HiOutlineBell, label: 'New alerts', value: s.unreadNotifications, color: 'text-blue-600 bg-blue-50 border-blue-200', to: '/alerts' },
  ].filter((a) => a.value > 0)

  return (
    <div className="max-w-6xl mx-auto space-y-6 sm:space-y-7">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-[28px] font-black text-gv-text leading-tight">Welcome back, <span className="text-gv-accent">Haider</span>!</h1>
          <p className="text-sm text-gv-muted mt-0.5">{showDate(new Date())}{branch && <> · <span className="font-semibold text-gv-primary-light">{branch.name}</span></>}</p>
        </div>
        {branch && (
          <Link to="/select-branch" className="lift shrink-0 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-gv-border bg-white text-[13px] font-semibold text-gv-text">
            <HiOutlineSwitchHorizontal className="w-4 h-4" /> <span className="hidden sm:inline">Switch Branch</span><span className="sm:hidden">Branch</span>
          </Link>
        )}
      </div>

      <div className="rise-each grid grid-cols-2 lg:grid-cols-4 gap-3">
        {QUICK.map(({ to, icon: Icon, label, desc, color }) => (
          <Link key={to} to={to} className={`lift group rounded-2xl p-4 sm:p-5 text-white bg-linear-to-br shadow-md ${color}`}>
            <span className="flex items-center justify-center w-11 h-11 rounded-xl bg-white/15 mb-3 transition-transform duration-200 group-hover:scale-110"><Icon className="w-6 h-6" /></span>
            <h2 className="text-[15px] sm:text-lg font-extrabold leading-tight">{label}</h2>
            <p className="text-xs sm:text-[13px] text-white/80 mt-0.5">{desc}</p>
          </Link>
        ))}
      </div>

      {failed && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3">
          <p className="text-sm font-semibold text-red-700">The numbers could not be loaded. Please check the internet.</p>
          <button type="button" onClick={load} className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700">Try again</button>
        </div>
      )}

      {!failed && (
        <section>
          <Title>Business today</Title>
          <div className="rise-each grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {numbers.map(({ icon: Icon, label, value, show, sub, color, to }) => (
              <Link key={label} to={to} className="lift rounded-2xl border border-gv-border bg-white p-4 hover:border-gv-accent/50">
                <span className={`flex items-center justify-center w-9 h-9 rounded-xl mb-3 ${color}`}><Icon className="w-5 h-5" /></span>
                <p className="text-xs font-semibold text-gv-muted leading-tight">{label}</p>
                {stats
                  ? <><p className="text-lg sm:text-xl font-black text-gv-text mt-1 leading-tight"><CountUp value={Number(value) || 0} show={show} /></p><p className="text-xs text-gv-muted mt-0.5">{sub}</p></>
                  : <><span className="skeleton block h-6 w-20 mt-1.5" /><span className="skeleton block h-3 w-14 mt-2" /></>}
              </Link>
            ))}
          </div>
        </section>
      )}

      {alerts.length > 0 && (
        <section>
          <Title>Needs attention</Title>
          <div className="rise-each grid grid-cols-2 lg:grid-cols-4 gap-3">
            {alerts.map(({ icon: Icon, label, value, color, to }) => (
              <Link key={label} to={to} className={`lift flex items-center gap-3 rounded-2xl border p-3.5 ${color}`}>
                <Icon className="w-6 h-6 shrink-0" />
                <div><p className="text-xl font-black leading-none">{value}</p><p className="text-xs font-semibold text-gv-muted mt-1">{label}</p></div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {(s.topOwingCustomers?.length > 0 || s.recentSales?.length > 0) && (
        <div className="rise-each grid lg:grid-cols-2 gap-4 items-start">
          {s.topOwingCustomers?.length > 0 && (
            <Panel title="Money to receive" to="/accounts">
              {s.topOwingCustomers.map((c) => (
                <Row key={c._id} mark={c.name?.[0]?.toUpperCase()} markColor="bg-red-50 text-red-600" title={c.name} note={c.phone || 'No phone'}>
                  <p className="text-sm font-extrabold text-red-600">{money(c.outstandingBalance)}</p>
                </Row>
              ))}
            </Panel>
          )}
          {s.recentSales?.length > 0 && (
            <Panel title="Recent sales" to="/sales">
              {s.recentSales.map((x) => (
                <Row key={x._id} mark={x.customerName?.[0]?.toUpperCase()} markColor="bg-gv-accent/10 text-gv-primary-light" title={x.customerName} note={`${x.invoiceNumber} · ${showDate(x.saleDate)}`}>
                  <p className="text-sm font-extrabold text-gv-text">{money(x.totalAmount)}</p>
                  <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${STATUS[x.status] || OTHER}`}>{x.status}</span>
                </Row>
              ))}
            </Panel>
          )}
        </div>
      )}

      <section>
        <Title>More tools</Title>
        <div className="grid grid-cols-3 lg:grid-cols-6 gap-2.5">
          {TOOLS.map(({ to, icon: Icon, label }) => (
            <Link key={label} to={to} className="lift flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-2 rounded-xl border border-gv-border bg-white px-3 py-3 text-[13px] font-bold text-gv-text hover:border-gv-accent/50">
              <Icon className="w-5 h-5 text-gv-accent" /> {label}
            </Link>
          ))}
        </div>
      </section>

      {s.recentActivity?.length > 0 && (
        <Panel title="Recent stock changes" to="/stock-logs">
          {s.recentActivity.map((log, i) => (
            <Row key={i} mark={log.type === 'ADJUSTMENT' ? 'ADJ' : log.type} markColor={MOVE[log.type] || OTHER} title={log.productName} note={[log.companyName, log.reason].filter(Boolean).join(' · ')}>
              <p className="text-sm font-bold text-gv-text">{log.quantity} units</p>
              <p className="text-xs text-gv-muted">{showDate(log.createdAt)}</p>
            </Row>
          ))}
        </Panel>
      )}

      <p className="text-center text-xs text-gv-muted">Developed by <a href="https://hamzabilal-dev.vercel.app/" target="_blank" rel="noopener noreferrer" className="font-bold text-gv-text hover:text-gv-accent">Hamza Bilal</a></p>
    </div>
  )
}

const Title = ({ children }) => <h2 className="text-base font-bold text-gv-text mb-3">{children}</h2>

function Panel({ title, to, children }) {
  return (
    <section className="rounded-2xl border border-gv-border bg-white overflow-hidden">
      <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-gv-border">
        <h2 className="text-[15px] font-bold text-gv-text">{title}</h2>
        <Link to={to} className="inline-flex items-center gap-1 text-xs font-semibold text-gv-accent hover:underline">View all <HiOutlineArrowRight className="w-3 h-3" /></Link>
      </div>
      <div className="divide-y divide-gv-bg">{children}</div>
    </section>
  )
}

function Row({ mark, markColor, title, note, children }) {
  return (
    <div className="flex items-center gap-3 px-4 sm:px-5 py-3 hover:bg-gv-bg/40">
      <span className={`flex items-center justify-center w-9 h-9 shrink-0 rounded-xl text-xs font-bold ${markColor}`}>{mark}</span>
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-bold text-gv-text truncate">{title}</p>
        <p className="text-xs text-gv-muted truncate">{note}</p>
      </div>
      <div className="text-right shrink-0">{children}</div>
    </div>
  )
}
