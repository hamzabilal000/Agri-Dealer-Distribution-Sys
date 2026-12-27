import { useState, useEffect } from 'react'
import api from '../services/api.js'
import toast from 'react-hot-toast'
import { HiOutlineChartBar, HiOutlineDownload, HiOutlineDocumentText, HiOutlineCube, HiOutlineCash } from 'react-icons/hi'

const fmt = (n) => `₨${(Number(n)||0).toLocaleString()}`
const inp = "px-3.5 py-2 rounded-lg border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30"

export default function Reports() {
  const [tab, setTab] = useState('sales')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [salesData, setSalesData] = useState(null)
  const [invData, setInvData] = useState(null)
  const [finData, setFinData] = useState(null)
  const [loading, setLoading] = useState(false)

  const fetchReport = async () => {
    setLoading(true)
    try {
      const params = {}
      if (startDate) params.startDate = startDate
      if (endDate) params.endDate = endDate
      if (tab === 'sales') { const { data } = await api.get('/reports/sales', { params }); setSalesData(data) }
      else if (tab === 'inventory') { const { data } = await api.get('/reports/inventory'); setInvData(data) }
      else if (tab === 'financial') { const { data } = await api.get('/reports/financial', { params }); setFinData(data) }
    } catch { toast.error('Failed to load report') } finally { setLoading(false) }
  }

  useEffect(() => { fetchReport() }, [tab])

  const exportCSV = (headers, rows, filename) => {
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = `${filename}.csv`; a.click()
  }

  const tabs = [
    { id: 'sales', label: 'Sales Report', icon: HiOutlineDocumentText },
    { id: 'inventory', label: 'Inventory Report', icon: HiOutlineCube },
    { id: 'financial', label: 'Financial Report', icon: HiOutlineCash },
  ]

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div><h1 className="text-2xl font-black text-gv-text flex items-center gap-3"><HiOutlineChartBar className="w-7 h-7 text-gv-accent" />Reports & Analytics</h1><p className="text-sm text-gv-muted">Sales, inventory & financial insights</p></div>

      <div className="flex flex-wrap items-center gap-3">
        {tabs.map(t => <button key={t.id} onClick={() => { setTab(t.id); document.getElementById('main-content')?.scrollTo(0, 0) }} className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${tab === t.id ? 'bg-gv-primary text-white shadow-lg shadow-gv-primary/20' : 'bg-white border border-gv-border text-gv-text hover:bg-gv-bg'}`}><t.icon className="w-4 h-4" />{t.label}</button>)}
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className={inp} />
          <span className="text-gv-muted text-sm">to</span>
          <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className={inp} />
          <button onClick={fetchReport} className="px-4 py-2 rounded-xl bg-gv-primary text-white text-sm font-semibold hover:bg-gv-primary-dark">Apply</button>
        </div>
      </div>

      {loading && <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-4 border-gv-primary border-t-transparent" /></div>}

      {/* ── SALES REPORT ── */}
      {!loading && tab === 'sales' && salesData && <div className="space-y-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[{ label: 'Total Sales', value: fmt(salesData.summary?.totalSales), color: 'text-gv-primary bg-gv-bg' },
            { label: 'Total Paid', value: fmt(salesData.summary?.totalPaid), color: 'text-emerald-600 bg-emerald-50' },
            { label: 'Discounts', value: fmt(salesData.summary?.totalDiscount), color: 'text-amber-600 bg-amber-50' },
            { label: 'Sale Count', value: salesData.summary?.saleCount || 0, color: 'text-blue-600 bg-blue-50' }
          ].map((c, i) => <div key={i} className="bg-white rounded-xl border border-gv-border p-4 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300"><p className="text-[10px] font-bold text-gv-muted uppercase">{c.label}</p><p className={`text-xl font-black mt-1 ${c.color.split(' ')[0]}`}>{c.value}</p></div>)}
        </div>

        {/* Daily Summary */}
        <div className="bg-white rounded-xl border border-gv-border overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-gv-bg/30 border-b border-gv-border"><h3 className="font-bold text-sm">Daily Summary</h3><button onClick={() => exportCSV(['Date','Count','Total','Paid'], salesData.dailySummary?.map(d => [d.date, d.count, d.total, d.paid]) || [], 'daily_sales')} className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-gv-bg text-xs font-semibold hover:bg-gv-border"><HiOutlineDownload className="w-3 h-3" />CSV</button></div>
          <table className="w-full text-sm"><thead><tr>{['Date','Sales Count','Total','Paid'].map(h => <th key={h} className="text-left px-4 py-2 text-xs font-semibold text-gv-muted">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-gv-border">{salesData.dailySummary?.slice(0, 15).map((d, i) => <tr key={i} className="hover:bg-gv-bg/20"><td className="px-4 py-2 font-semibold">{d.date}</td><td className="px-4 py-2">{d.count}</td><td className="px-4 py-2 font-bold">{fmt(d.total)}</td><td className="px-4 py-2 text-emerald-600">{fmt(d.paid)}</td></tr>)}</tbody></table>
        </div>

        {/* Top Products & Customers side by side */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-gv-border overflow-hidden"><div className="px-4 py-3 bg-gv-bg/30 border-b border-gv-border"><h3 className="font-bold text-sm">Top Products</h3></div>
            <table className="w-full text-sm"><thead><tr>{['Product','Qty Sold','Revenue'].map(h => <th key={h} className="text-left px-4 py-2 text-xs font-semibold text-gv-muted">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gv-border">{salesData.topProducts?.map((p, i) => <tr key={i} className="hover:bg-gv-bg/20"><td className="px-4 py-2 font-semibold">{p.name}</td><td className="px-4 py-2">{p.qtySold}</td><td className="px-4 py-2 font-bold text-emerald-600">{fmt(p.revenue)}</td></tr>)}</tbody></table>
          </div>
          <div className="bg-white rounded-xl border border-gv-border overflow-hidden"><div className="px-4 py-3 bg-gv-bg/30 border-b border-gv-border"><h3 className="font-bold text-sm">Top Customers</h3></div>
            <table className="w-full text-sm"><thead><tr>{['Customer','Sales','Total'].map(h => <th key={h} className="text-left px-4 py-2 text-xs font-semibold text-gv-muted">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gv-border">{salesData.topCustomers?.map((c, i) => <tr key={i} className="hover:bg-gv-bg/20"><td className="px-4 py-2 font-semibold">{c.name}</td><td className="px-4 py-2">{c.count}</td><td className="px-4 py-2 font-bold text-gv-primary">{fmt(c.total)}</td></tr>)}</tbody></table>
          </div>
        </div>
      </div>}

      {/* ── INVENTORY REPORT ── */}
      {!loading && tab === 'inventory' && invData && <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[{ label: 'Total Items', value: invData.totalItems, color: 'text-blue-600' }, { label: 'Stock Value', value: fmt(invData.totalStockValue), color: 'text-emerald-600' }, { label: 'Cost Value', value: fmt(invData.totalCostValue), color: 'text-gv-primary' }, { label: 'Potential Profit', value: fmt((invData.totalStockValue||0)-(invData.totalCostValue||0)), color: 'text-purple-600' }
          ].map((c, i) => <div key={i} className="bg-white rounded-xl border border-gv-border p-4 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300"><p className="text-[10px] font-bold text-gv-muted uppercase">{c.label}</p><p className={`text-xl font-black mt-1 ${c.color}`}>{c.value}</p></div>)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-gv-border overflow-hidden"><div className="px-4 py-3 bg-gv-bg/30 border-b border-gv-border"><h3 className="font-bold text-sm">🏆 Best Sellers</h3></div>
            <table className="w-full text-sm"><thead><tr>{['Product','Qty Sold','Revenue'].map(h => <th key={h} className="text-left px-4 py-2 text-xs font-semibold text-gv-muted">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gv-border">{invData.bestSellers?.map((p, i) => <tr key={i}><td className="px-4 py-2 font-semibold">{p.name}</td><td className="px-4 py-2">{p.qtySold}</td><td className="px-4 py-2 font-bold text-emerald-600">{fmt(p.revenue)}</td></tr>)}</tbody></table>
          </div>
          <div className="bg-white rounded-xl border border-gv-border overflow-hidden"><div className="px-4 py-3 bg-gv-bg/30 border-b border-gv-border"><h3 className="font-bold text-sm">🐌 Slow Moving</h3></div>
            <table className="w-full text-sm"><thead><tr>{['Product','Stock','Company'].map(h => <th key={h} className="text-left px-4 py-2 text-xs font-semibold text-gv-muted">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gv-border">{invData.slowMoving?.map((p, i) => <tr key={i}><td className="px-4 py-2 font-semibold">{p.productName}</td><td className="px-4 py-2">{p.quantity} {p.unit}</td><td className="px-4 py-2 text-gv-muted">{p.companyName}</td></tr>)}</tbody></table>
          </div>
        </div>
        {(invData.lowStock?.length > 0 || invData.expired?.length > 0) && <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {invData.lowStock?.length > 0 && <div className="bg-white rounded-xl border border-amber-200 overflow-hidden"><div className="px-4 py-3 bg-amber-50 border-b border-amber-200"><h3 className="font-bold text-sm text-amber-700">⚠️ Low Stock ({invData.lowStock.length})</h3></div>
            <div className="divide-y divide-gv-border">{invData.lowStock.slice(0, 10).map((p, i) => <div key={i} className="px-4 py-2 flex justify-between text-sm"><span className="font-semibold">{p.productName}</span><span className="text-amber-600 font-bold">{p.quantity} {p.unit}</span></div>)}</div></div>}
          {invData.expired?.length > 0 && <div className="bg-white rounded-xl border border-red-200 overflow-hidden"><div className="px-4 py-3 bg-red-50 border-b border-red-200"><h3 className="font-bold text-sm text-red-700">🚫 Expired ({invData.expired.length})</h3></div>
            <div className="divide-y divide-gv-border">{invData.expired.slice(0, 10).map((p, i) => <div key={i} className="px-4 py-2 flex justify-between text-sm"><span className="font-semibold">{p.productName}</span><span className="text-red-600 text-xs">{new Date(p.expiryDate).toLocaleDateString()}</span></div>)}</div></div>}
        </div>}
      </div>}

      {/* ── FINANCIAL REPORT ── */}
      {!loading && tab === 'financial' && finData && <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[{ label: 'Revenue', value: fmt(finData.totalRevenue), color: 'text-emerald-600' }, { label: 'Purchases', value: fmt(finData.totalPurchases), color: 'text-red-600' }, { label: 'Gross Profit', value: fmt(finData.grossProfit), color: 'text-gv-primary' }, { label: 'Receivable', value: fmt(finData.totalReceivable), color: 'text-amber-600' }
          ].map((c, i) => <div key={i} className="bg-white rounded-xl border border-gv-border p-4 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300"><p className="text-[10px] font-bold text-gv-muted uppercase">{c.label}</p><p className={`text-xl font-black mt-1 ${c.color}`}>{c.value}</p></div>)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-gv-border overflow-hidden"><div className="px-4 py-3 bg-gv-bg/30 border-b border-gv-border flex items-center justify-between"><h3 className="font-bold text-sm">Company-wise Purchases</h3><button onClick={() => exportCSV(['Company','Total','Count'], finData.companyWise?.map(c => [c.name, c.total, c.count]) || [], 'company_purchases')} className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-gv-bg text-xs font-semibold hover:bg-gv-border"><HiOutlineDownload className="w-3 h-3" />CSV</button></div>
            <table className="w-full text-sm"><thead><tr>{['Company','Total','Orders'].map(h => <th key={h} className="text-left px-4 py-2 text-xs font-semibold text-gv-muted">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gv-border">{finData.companyWise?.map((c, i) => <tr key={i}><td className="px-4 py-2 font-semibold">{c.name}</td><td className="px-4 py-2 font-bold">{fmt(c.total)}</td><td className="px-4 py-2">{c.count}</td></tr>)}</tbody></table>
          </div>
          <div className="bg-white rounded-xl border border-gv-border overflow-hidden"><div className="px-4 py-3 bg-gv-bg/30 border-b border-gv-border flex items-center justify-between"><h3 className="font-bold text-sm">Customer-wise Sales</h3><button onClick={() => exportCSV(['Customer','Total','Count'], finData.customerWise?.map(c => [c.name, c.total, c.count]) || [], 'customer_sales')} className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-gv-bg text-xs font-semibold hover:bg-gv-border"><HiOutlineDownload className="w-3 h-3" />CSV</button></div>
            <table className="w-full text-sm"><thead><tr>{['Customer','Total','Sales'].map(h => <th key={h} className="text-left px-4 py-2 text-xs font-semibold text-gv-muted">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gv-border">{finData.customerWise?.map((c, i) => <tr key={i}><td className="px-4 py-2 font-semibold">{c.name}</td><td className="px-4 py-2 font-bold">{fmt(c.total)}</td><td className="px-4 py-2">{c.count}</td></tr>)}</tbody></table>
          </div>
        </div>
      </div>}
    </div>
  )
}
