import { useState, useEffect } from 'react'
import api from '../services/api.js'
import toast from 'react-hot-toast'
import { HiOutlineBell, HiOutlineCheck, HiOutlineTrash, HiOutlineExclamation, HiOutlineClock, HiOutlineCash, HiOutlineRefresh, HiOutlineX, HiOutlineEyeOff } from 'react-icons/hi'

const catConfig = {
  stock_alert: { label: 'Stock Alerts', icon: HiOutlineExclamation, bg: 'bg-amber-100', text: 'text-amber-600', border: 'border-amber-200' },
  expiry_alert: { label: 'Expiry Alerts', icon: HiOutlineClock, bg: 'bg-red-100', text: 'text-red-600', border: 'border-red-200' },
  payment_alert: { label: 'Payment Due', icon: HiOutlineCash, bg: 'bg-purple-100', text: 'text-purple-600', border: 'border-purple-200' },
  system: { label: 'System', icon: HiOutlineBell, bg: 'bg-blue-100', text: 'text-blue-600', border: 'border-blue-200' },
}
const priColor = { critical: 'bg-red-500', high: 'bg-orange-500', medium: 'bg-amber-400', low: 'bg-gray-300' }

export default function Alerts() {
  const [notifications, setNotifications] = useState([])
  const [categoryCounts, setCategoryCounts] = useState({})
  const [lowStock, setLowStock] = useState([])
  const [expiry, setExpiry] = useState({ expired: [], expiringSoon: [] })
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('all')
  const [filterCat, setFilterCat] = useState('')

  const fetchAll = async () => {
    setLoading(true)
    try {
      const params = {}
      if (filterCat) params.category = filterCat
      const [n, l, e] = await Promise.all([api.get('/notifications', { params }), api.get('/inventory/low-stock'), api.get('/inventory/expiry-alerts')])
      setNotifications(n.data.notifications); setCategoryCounts(n.data.categoryCounts || {}); setLowStock(l.data.items); setExpiry(e.data)
    } catch {} finally { setLoading(false) }
  }

  useEffect(() => { fetchAll() }, [filterCat])

  const markRead = async (id) => { await api.put(`/notifications/${id}/read`); setNotifications(p => p.map(n => n._id === id ? { ...n, isRead: true } : n)) }
  const markAllRead = async () => { await api.put('/notifications/read-all', null, { params: { category: filterCat || undefined } }); toast.success('All marked read'); fetchAll() }
  const dismiss = async (id) => { await api.put(`/notifications/${id}/dismiss`); setNotifications(p => p.filter(n => n._id !== id)); toast.success('Dismissed') }
  const deleteNotif = async (id) => { await api.delete(`/notifications/${id}`); setNotifications(p => p.filter(n => n._id !== id)) }
  const clearRead = async () => { await api.delete('/notifications/clear', { params: { category: filterCat || undefined } }); toast.success('Cleared read'); fetchAll() }
  const triggerCheck = async () => { await api.post('/notifications/trigger-alerts'); toast.success('Alert check completed'); fetchAll() }

  const totalUnread = Object.values(categoryCounts).reduce((s, c) => s + c, 0)

  const tabs = [
    { key: 'all', label: 'All Notifications', count: totalUnread },
    { key: 'lowstock', label: 'Low Stock', count: lowStock.length },
    { key: 'expiry', label: 'Expiry Alerts', count: (expiry.expired?.length || 0) + (expiry.expiringSoon?.length || 0) },
  ]

  if (loading) return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-4 border-gv-primary border-t-transparent" /></div>

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-black text-gv-text flex items-center gap-3"><HiOutlineBell className="w-7 h-7 text-gv-accent" /> Alerts & Notifications</h1>
        <div className="flex items-center gap-2">
          <button onClick={triggerCheck} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gv-border text-xs font-semibold hover:bg-gv-bg"><HiOutlineRefresh className="w-4 h-4" />Run Check</button>
          <button onClick={markAllRead} className="text-sm font-semibold text-gv-accent hover:underline">Mark all read</button>
          <button onClick={clearRead} className="text-sm font-semibold text-red-500 hover:underline">Clear read</button>
        </div>
      </div>

      {/* Category summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {Object.entries(catConfig).map(([key, cfg]) => (
          <button key={key} onClick={() => { setFilterCat(filterCat === key ? '' : key); setTab('all') }} className={`p-3 rounded-xl border transition-all text-left ${filterCat === key ? `${cfg.border} ${cfg.bg}` : 'border-gv-border bg-white hover:bg-gv-bg'}`}>
            <div className="flex items-center gap-2 mb-1"><cfg.icon className={`w-4 h-4 ${cfg.text}`} /><span className="text-xs font-bold text-gv-muted uppercase">{cfg.label}</span></div>
            <p className={`text-xl font-black ${cfg.text}`}>{categoryCounts[key] || 0}</p>
          </button>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gv-border pb-1">
        {tabs.map(t => <button key={t.key} onClick={() => { setTab(t.key); document.getElementById('main-content')?.scrollTo(0, 0) }} className={`px-4 py-2 text-sm font-semibold rounded-t-lg transition-colors ${tab === t.key ? 'text-gv-primary border-b-2 border-gv-primary' : 'text-gv-muted hover:text-gv-text'}`}>{t.label} {t.count > 0 && <span className="ml-1 px-1.5 py-0.5 bg-red-100 text-red-600 rounded-full text-[10px] font-bold">{t.count}</span>}</button>)}
      </div>

      {/* ── All Notifications ── */}
      {tab === 'all' && <div className="space-y-2">
        {notifications.length === 0 ? <p className="text-center text-gv-muted py-8">No notifications{filterCat ? ` in ${catConfig[filterCat]?.label}` : ''}</p>
        : notifications.map(n => {
          const cfg = catConfig[n.category] || catConfig.system
          return (
            <div key={n._id} className={`flex items-start gap-4 p-4 rounded-xl border transition-all ${n.isRead ? 'bg-white border-gv-border opacity-70' : `bg-white ${cfg.border} shadow-sm`}`}>
              <div className="relative flex-shrink-0">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${cfg.bg} ${cfg.text}`}><cfg.icon className="w-5 h-5" /></div>
                {n.priority && <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${priColor[n.priority] || priColor.medium}`} title={n.priority} />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap"><p className="text-sm font-bold text-gv-text">{n.title}</p><span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${cfg.bg} ${cfg.text}`}>{cfg.label}</span>{n.priority === 'critical' && <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-100 text-red-700">CRITICAL</span>}</div>
                <p className="text-xs text-gv-muted mt-0.5">{n.message}</p>
                <p className="text-[10px] text-gv-muted mt-1">{new Date(n.createdAt).toLocaleString()}{n.dueDate && ` · Due: ${new Date(n.dueDate).toLocaleDateString()}`}</p>
              </div>
              <div className="flex gap-1 flex-shrink-0">
                {!n.isRead && <button onClick={() => markRead(n._id)} className="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-600" title="Mark read"><HiOutlineCheck className="w-4 h-4" /></button>}
                <button onClick={() => dismiss(n._id)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500" title="Dismiss"><HiOutlineEyeOff className="w-4 h-4" /></button>
                <button onClick={() => deleteNotif(n._id)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500" title="Delete"><HiOutlineTrash className="w-4 h-4" /></button>
              </div>
            </div>
          )
        })}
      </div>}

      {/* ── Low Stock ── */}
      {tab === 'lowstock' && <div className="bg-white rounded-xl border border-gv-border overflow-hidden">
        {lowStock.length === 0 ? <p className="text-center text-gv-muted py-8">All stock levels are healthy</p>
        : <table className="w-full text-sm"><thead className="bg-gv-bg/50"><tr>{['Product', 'Company', 'Quantity', 'Threshold'].map(h => <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-gv-muted uppercase">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gv-border">{lowStock.map(i => <tr key={i._id} className="hover:bg-amber-50/50"><td className="px-5 py-3 font-bold text-gv-text">{i.productName}</td><td className="px-5 py-3 text-gv-muted">{i.companyName}</td><td className="px-5 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-bold ${i.quantity === 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>{i.quantity} {i.unit}</span></td><td className="px-5 py-3 text-gv-muted">{i.lowStockThreshold} {i.unit}</td></tr>)}</tbody></table>}
      </div>}

      {/* ── Expiry ── */}
      {tab === 'expiry' && <div className="space-y-6">
        {expiry.expired?.length > 0 && <div><h3 className="text-sm font-bold text-red-600 mb-2">⚠️ Expired ({expiry.expired.length})</h3><div className="bg-white rounded-xl border border-red-200 overflow-hidden"><table className="w-full text-sm"><thead className="bg-red-50"><tr>{['Product', 'Company', 'Expiry Date', 'Qty'].map(h => <th key={h} className="text-left px-5 py-2 text-xs font-semibold text-red-600 uppercase">{h}</th>)}</tr></thead><tbody className="divide-y divide-red-100">{expiry.expired.map(i => <tr key={i._id}><td className="px-5 py-2 font-bold">{i.productName}</td><td className="px-5 py-2 text-gv-muted">{i.companyName}</td><td className="px-5 py-2 text-red-600 font-semibold">{new Date(i.expiryDate).toLocaleDateString()}</td><td className="px-5 py-2">{i.quantity} {i.unit}</td></tr>)}</tbody></table></div></div>}
        {expiry.expiringSoon?.length > 0 && <div><h3 className="text-sm font-bold text-orange-600 mb-2">⏰ Expiring Soon ({expiry.expiringSoon.length})</h3><div className="bg-white rounded-xl border border-orange-200 overflow-hidden"><table className="w-full text-sm"><thead className="bg-orange-50"><tr>{['Product', 'Company', 'Expiry Date', 'Qty'].map(h => <th key={h} className="text-left px-5 py-2 text-xs font-semibold text-orange-600 uppercase">{h}</th>)}</tr></thead><tbody className="divide-y divide-orange-100">{expiry.expiringSoon.map(i => <tr key={i._id}><td className="px-5 py-2 font-bold">{i.productName}</td><td className="px-5 py-2 text-gv-muted">{i.companyName}</td><td className="px-5 py-2 text-orange-600 font-semibold">{new Date(i.expiryDate).toLocaleDateString()}</td><td className="px-5 py-2">{i.quantity} {i.unit}</td></tr>)}</tbody></table></div></div>}
        {(!expiry.expired?.length && !expiry.expiringSoon?.length) && <p className="text-center text-gv-muted py-8">No expiry alerts</p>}
      </div>}
    </div>
  )
}
