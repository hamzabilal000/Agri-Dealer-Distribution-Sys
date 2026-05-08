import { useState, useEffect } from 'react'
import api from '../services/api.js'
import { HiOutlineClipboardList } from 'react-icons/hi'

export default function StockLogs() {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [filterType, setFilterType] = useState('')

  useEffect(() => {
    const params = {}
    if (filterType) params.type = filterType
    api.get('/stocklogs', { params }).then(r => setLogs(r.data.logs)).catch(() => {}).finally(() => setLoading(false))
  }, [filterType])

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gv-text flex items-center gap-3"><HiOutlineClipboardList className="w-7 h-7 text-gv-accent" /> Stock Movement Logs</h1>
          <p className="text-sm text-gv-muted">Track all inventory movements</p>
        </div>
        <select value={filterType} onChange={e => setFilterType(e.target.value)} className="px-4 py-2.5 rounded-xl border border-gv-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30">
          <option value="">All Types</option>
          <option value="IN">Stock IN</option>
          <option value="OUT">Stock OUT</option>
          <option value="ADJUSTMENT">Adjustments</option>
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-4 border-gv-primary border-t-transparent" /></div>
      ) : logs.length === 0 ? (
        <div className="bg-white rounded-xl border border-gv-border p-12 text-center"><p className="text-gv-muted">No stock movements recorded yet.</p></div>
      ) : (
        <div className="bg-white rounded-xl border border-gv-border overflow-hidden shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-gv-bg/50">
              <tr>{['Type', 'Product', 'Company', 'Qty', 'Previous', 'New', 'Reason', 'Date'].map(h => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gv-muted uppercase tracking-wider">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gv-border">
              {logs.map(log => (
                <tr key={log._id} className="hover:bg-gv-bg/30">
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${log.type === 'IN' ? 'bg-emerald-100 text-emerald-700' : log.type === 'OUT' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>{log.type}</span>
                  </td>
                  <td className="px-4 py-3 font-bold text-gv-text">{log.productName}</td>
                  <td className="px-4 py-3 text-gv-muted">{log.companyName || '—'}</td>
                  <td className="px-4 py-3 font-semibold">{log.quantity}</td>
                  <td className="px-4 py-3 text-gv-muted">{log.previousQuantity}</td>
                  <td className="px-4 py-3 font-semibold text-gv-text">{log.newQuantity}</td>
                  <td className="px-4 py-3 text-gv-muted text-xs">{log.reason || '—'}</td>
                  <td className="px-4 py-3 text-gv-muted text-xs">{new Date(log.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
