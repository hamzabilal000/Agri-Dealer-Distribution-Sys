import { useState, useEffect, useCallback } from 'react'
import api, { ONE_MINUTE } from '../services/api.js'
import { showDate } from '../utils/date.js'
import ListLoading from '../components/ListLoading.jsx'
import toast from 'react-hot-toast'
import Modal from '../components/Modal.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useNavigate } from 'react-router-dom'
import ConfirmModal from '../components/ConfirmModal.jsx'
import { useFormId, savedText, notSavedText } from '../utils/useFormId.js'
import { HiOutlinePlus, HiOutlineSearch, HiOutlinePencil, HiOutlineTrash, HiOutlineX, HiOutlineOfficeBuilding, HiOutlineSwitchHorizontal, HiOutlineGlobe, HiOutlineChartBar, HiOutlineCheck, HiOutlineArrowRight, HiOutlineExclamation } from 'react-icons/hi'

const inp = "w-full px-3.5 py-2.5 rounded-lg border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30"
const fmt = (n) => `₨${(Number(n)||0).toLocaleString()}`

export default function BranchManagement() {
  const { selectedBranch, selectBranch } = useAuth()
  const navigate = useNavigate()
  const [tab, setTab] = useState('branches')
  const [branches, setBranches] = useState([])
  const [transfers, setTransfers] = useState([])
  const [rates, setRates] = useState([])
  const [central, setCentral] = useState(null)
  const [inventory, setInventory] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({ name: '', code: '', address: '', phone: '', manager: '', baseCurrency: 'PKR' })
  const [saving, setSaving] = useState(false)
  const transferId = useFormId()
  const newBranchId = useFormId()
  const [showTransfer, setShowTransfer] = useState(false)
  const [tfForm, setTfForm] = useState({ sourceBranch: '', destinationBranch: '', notes: '' })
  const [tfItems, setTfItems] = useState([{ inventory: '', quantity: '' }])
  const [showRate, setShowRate] = useState(false)
  const [rateForm, setRateForm] = useState({ fromCurrency: 'USD', toCurrency: 'PKR', rate: '' })
  const [confirmAction, setConfirmAction] = useState(null) // { onConfirm, title, message }

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [b, t, r, c, i] = await Promise.all([api.get('/branches'), api.get('/branches/transfers'), api.get('/branches/exchange-rates'), api.get('/branches/central-dashboard'), api.get('/inventory')])
      setBranches(b.data.branches); setTransfers(t.data.transfers); setRates(r.data.rates); setCentral(c.data.dashboard); setInventory(i.data.inventory || [])
    } catch {} finally { setLoading(false) }
  }, [])
  useEffect(() => { fetchAll() }, [fetchAll])

  // Only products of the "From" branch can be sent
  const chooseSource = async (sourceBranch) => {
    setTfForm({ ...tfForm, sourceBranch }); setTfItems([{ inventory: '', quantity: '' }]); setInventory([])
    if (!sourceBranch) return
    try { const { data } = await api.get('/inventory', { headers: { 'x-branch-id': sourceBranch } }); setInventory(data.inventory || []) }
    catch { toast.error('Could not load products of this branch') }
  }

  // ── Branch CRUD ──
  const handleSubmit = async (e) => {
    e.preventDefault(); if (!form.name || !form.code) return toast.error('Name and code required')
    setSaving(true)
    try {
      if (editing) { await api.put(`/branches/${editing}`, form); toast.success('Updated') }
      else { const { data } = await api.post('/branches', { ...form, requestId: newBranchId.get() }, ONE_MINUTE); toast.success(savedText(data, 'Branch created')) }
      setShowModal(false); setForm({ name: '', code: '', address: '', phone: '', manager: '', baseCurrency: 'PKR' }); setEditing(null); fetchAll()
    } catch (err) { toast.error(editing ? err.response?.data?.message || 'Error' : notSavedText(err)) } finally { setSaving(false) }
  }
  const handleEdit = (b) => { setForm({ name: b.name, code: b.code, address: b.address || '', phone: b.phone || '', manager: b.manager || '', baseCurrency: b.baseCurrency || 'PKR' }); setEditing(b._id); setShowModal(true) }
  const handleDelete = async (id) => { await api.delete(`/branches/${id}`, ONE_MINUTE); toast.success('Deactivated'); fetchAll() }

  // Hard delete current branch
  const handleHardDelete = async (branchId, branchName) => {
    // An error here is shown in the question box
    await api.delete(`/branches/${branchId}/hard`, { ...ONE_MINUTE, data: { name: branchName } })
    toast.success(`Branch "${branchName}" deleted permanently`)
    // Clear selection and redirect
    localStorage.removeItem('selectedBranch')
    localStorage.removeItem('selectedBranchId')
    selectBranch(null)
    try {
      // Check remaining branches
      const { data } = await api.get('/branches')
      if (data.branches?.length === 0) {
        navigate('/branch-setup')
      } else if (data.branches?.length === 1) {
        selectBranch(data.branches[0])
        navigate('/')
      } else {
        navigate('/select-branch')
      }
    } catch {
      navigate('/select-branch')
    }
  }

  // ── Transfer ──
  const handleTransfer = async (e) => {
    e.preventDefault()
    const valid = tfItems.filter(i => i.inventory && Number(i.quantity) > 0)
    if (!tfForm.sourceBranch || !tfForm.destinationBranch || !valid.length) return toast.error('Fill all fields')
    try {
      const { data } = await api.post('/branches/transfers', { ...tfForm, requestId: transferId.get(), items: valid }, ONE_MINUTE)
      toast.success(savedText(data, 'Transfer initiated!', data.transfer?.transferNumber)); transferId.renew(); setShowTransfer(false); setTfItems([{ inventory: '', quantity: '' }]); fetchAll()
    } catch (err) { toast.error(notSavedText(err)) }
  }
  const receiveTransfer = async (id) => { try { await api.put(`/branches/transfers/${id}/receive`); toast.success('Received!') } catch (err) { toast.error(err.response?.data?.message || 'Error') } fetchAll() }
  const cancelTransfer = async (id) => { try { await api.put(`/branches/transfers/${id}/cancel`); toast.success('Cancelled') } catch (err) { toast.error(err.response?.data?.message || 'Error') } fetchAll() }

  // ── Exchange Rate ──
  const handleRate = async (e) => {
    e.preventDefault()
    if (!rateForm.rate) return toast.error('Enter rate')
    await api.post('/branches/exchange-rates', rateForm)
    toast.success('Rate set!'); setShowRate(false); fetchAll()
  }

  const statusColor = (s) => s === 'received' ? 'bg-emerald-100 text-emerald-700' : s === 'in_transit' ? 'bg-blue-100 text-blue-700' : s === 'cancelled' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'

  const tabs = [
    { id: 'branches', label: 'Branches', icon: HiOutlineOfficeBuilding },
    { id: 'transfers', label: 'Stock Transfers', icon: HiOutlineSwitchHorizontal },
    { id: 'rates', label: 'Exchange Rates', icon: HiOutlineGlobe },
    { id: 'central', label: 'Central Dashboard', icon: HiOutlineChartBar },
  ]

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div><h1 className="text-2xl font-black text-gv-text flex items-center gap-3"><HiOutlineOfficeBuilding className="w-7 h-7 text-gv-accent" />Branch Management</h1><p className="text-sm text-gv-muted">Multi-branch operations & scaling</p></div>
        <div className="flex gap-2">
          <button onClick={() => { newBranchId.renew(); setForm({ name: '', code: '', address: '', phone: '', manager: '', baseCurrency: 'PKR' }); setEditing(null); setShowModal(true) }} className="inline-flex items-center gap-2 px-4 py-2 bg-gv-primary text-white rounded-xl font-semibold text-sm"><HiOutlinePlus className="w-4 h-4" />New Branch</button>
          <button onClick={() => { transferId.renew(); setShowTransfer(true) }} className="inline-flex items-center gap-2 px-4 py-2 border border-gv-border rounded-xl font-semibold text-sm hover:bg-gv-bg"><HiOutlineSwitchHorizontal className="w-4 h-4" />Transfer Stock</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">{tabs.map(t => <button key={t.id} onClick={() => { setTab(t.id); document.getElementById('main-content')?.scrollTo(0, 0) }} className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${tab === t.id ? 'bg-gv-primary text-white shadow-lg shadow-gv-primary/20' : 'bg-white border border-gv-border hover:bg-gv-bg'}`}><t.icon className="w-4 h-4" />{t.label}</button>)}</div>

      {loading && <ListLoading />}

      {/* ── Branches ── */}
      {!loading && tab === 'branches' && <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {branches.length === 0 ? <div className="col-span-3 bg-white rounded-xl border border-gv-border p-12 text-center"><p className="text-gv-muted">No branches yet. Create your first branch.</p></div>
        : <>{branches.map(b => <div key={b._id} className={`bg-white rounded-xl border p-5 hover:shadow-md transition-shadow ${b.isMain ? 'border-gv-accent ring-2 ring-gv-accent/20' : 'border-gv-border'} ${selectedBranch?._id === b._id ? 'ring-2 ring-blue-400/30' : ''}`}>
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-lg bg-gv-primary/10 flex items-center justify-center"><span className="text-gv-primary font-bold text-sm">{b.code}</span></div><div><h3 className="font-bold text-gv-text">{b.name}</h3>{b.isMain && <span className="text-[10px] font-bold text-gv-accent uppercase">Main Branch</span>}{selectedBranch?._id === b._id && <span className="ml-1 text-[10px] font-bold text-blue-600 uppercase">• Active</span>}</div></div>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700">{b.baseCurrency}</span>
          </div>
          {b.address && <p className="text-xs text-gv-muted mb-1 truncate">📍 {b.address}</p>}
          {b.manager && <p className="text-xs text-gv-muted mb-1">👤 {b.manager}</p>}
          {b.phone && <p className="text-xs text-gv-muted mb-1">📞 {b.phone}</p>}
          <div className="flex justify-end gap-1 mt-3 pt-3 border-t border-gv-border">
            <button onClick={() => handleEdit(b)} className="p-2 rounded-lg hover:bg-blue-50 text-blue-600" title="Edit"><HiOutlinePencil className="w-4 h-4" /></button>
            {!b.isMain && <button onClick={() => setConfirmAction({ onConfirm: () => handleDelete(b._id), typeText: b.name, confirmText: 'Deactivate', title: `Deactivate "${b.name}"?`, message: 'This branch will be hidden. Its bills and stock will stay saved, but you cannot open it again in the app.' })} className="p-2 rounded-lg hover:bg-amber-50 text-amber-500" title="Deactivate"><HiOutlineX className="w-4 h-4" /></button>}
            {!b.isMain && <button onClick={() => setConfirmAction({ onConfirm: () => handleHardDelete(b._id, b.name), typeText: b.name, confirmText: 'Delete', title: `Delete "${b.name}" permanently?`, message: `⚠️ This will permanently delete this branch and ALL its data — inventory, sales, purchases, customers, payables, and more. This action CANNOT be undone.`, variant: 'danger' })} className="p-2 rounded-lg hover:bg-red-50 text-red-500" title="Delete permanently"><HiOutlineTrash className="w-4 h-4" /></button>}
          </div>
        </div>)}
        {/* Create Another Branch card */}
        <button onClick={() => { newBranchId.renew(); setForm({ name: '', code: '', address: '', phone: '', manager: '', baseCurrency: 'PKR' }); setEditing(null); setShowModal(true) }} className="group bg-white rounded-xl border-2 border-dashed border-gv-border p-5 hover:border-gv-accent hover:shadow-md transition-all flex flex-col items-center justify-center gap-3 min-h-[160px]">
          <div className="w-12 h-12 rounded-xl bg-gv-primary/5 group-hover:bg-gv-accent/10 flex items-center justify-center transition-colors"><HiOutlinePlus className="w-6 h-6 text-gv-muted group-hover:text-gv-accent transition-colors" /></div>
          <span className="text-sm font-bold text-gv-muted group-hover:text-gv-accent transition-colors">Create Another Branch</span>
          <span className="text-[10px] text-gv-muted">Each branch has independent data</span>
        </button>
        </>}
      </div>}

      {/* ── Transfers ── */}
      {!loading && tab === 'transfers' && <div className="bg-white rounded-xl border border-gv-border overflow-hidden">
        {transfers.length === 0 ? <p className="text-center text-gv-muted py-8">No transfers yet.</p>
        : <table className="w-full text-sm"><thead className="bg-gv-bg/50"><tr>{['Transfer #','From','To','Items','Status','Date','Actions'].map(h => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gv-muted uppercase">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gv-border">{transfers.map(t => <tr key={t._id} className="hover:bg-gv-bg/30">
            <td className="px-4 py-3 font-bold text-gv-primary">{t.transferNumber}</td>
            <td className="px-4 py-3 font-semibold">{t.sourceBranchName}</td>
            <td className="px-4 py-3 font-semibold">{t.destinationBranchName}</td>
            <td className="px-4 py-3">{t.items?.map(i => `${i.productName} ×${i.quantity}`).join(', ')}</td>
            <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusColor(t.status)}`}>{t.status?.replace('_', ' ').toUpperCase()}</span></td>
            <td className="px-4 py-3 text-xs text-gv-muted">{showDate(t.createdAt)}</td>
            <td className="px-4 py-3"><div className="flex gap-1">
              {t.status === 'in_transit' && <button onClick={() => receiveTransfer(t._id)} className="px-2 py-1 rounded bg-emerald-50 text-emerald-600 text-xs font-semibold hover:bg-emerald-100">Receive</button>}
              {(t.status === 'pending' || t.status === 'in_transit') && <button onClick={() => setConfirmAction({ onConfirm: () => cancelTransfer(t._id), title: 'Cancel this transfer?', message: `This stock transfer will be cancelled. The items go back to the stock of ${t.sourceBranchName}.` })} className="px-2 py-1 rounded bg-red-50 text-red-600 text-xs font-semibold hover:bg-red-100">Cancel</button>}
            </div></td>
          </tr>)}</tbody></table>}
      </div>}

      {/* ── Exchange Rates ── */}
      {!loading && tab === 'rates' && <div className="space-y-4">
        <button onClick={() => setShowRate(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-gv-primary text-white rounded-xl font-semibold text-sm"><HiOutlinePlus className="w-4 h-4" />Set Rate</button>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">{rates.map((r, i) => <div key={i} className="bg-white rounded-xl border border-gv-border p-4"><div className="flex items-center gap-2 mb-2"><span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 text-xs font-bold">{r.fromCurrency}</span><HiOutlineArrowRight className="w-4 h-4 text-gv-muted" /><span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-xs font-bold">{r.toCurrency}</span></div><p className="text-2xl font-black text-gv-text">{r.rate}</p><p className="text-[10px] text-gv-muted mt-1">Updated: {showDate(r.effectiveDate)}</p></div>)}</div>
        {rates.length === 0 && <p className="text-gv-muted text-center py-4">No exchange rates configured.</p>}
      </div>}

      {/* ── Central Dashboard ── */}
      {!loading && tab === 'central' && central && <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[{ label: 'Branches', value: central.branchCount, color: 'text-blue-600' }, { label: 'Total Sales', value: fmt(central.totalSales), color: 'text-emerald-600' }, { label: 'Total Receivable', value: fmt(central.totalReceivable), color: 'text-red-600' }, { label: 'Total Stock Value', value: fmt(central.totalStockValue), color: 'text-gv-primary' }
          ].map((c, i) => <div key={i} className="bg-white rounded-xl border border-gv-border p-4"><p className="text-[10px] font-bold text-gv-muted uppercase">{c.label}</p><p className={`text-xl font-black mt-1 ${c.color}`}>{c.value}</p></div>)}
        </div>
      </div>}

      <Modal open={showModal} onClose={() => setShowModal(false)} size="md">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gv-border"><h2 className="text-lg font-bold">{editing ? 'Edit' : 'New'} Branch</h2><button onClick={() => setShowModal(false)} className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button></div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold mb-1.5">Name *</label><input value={form.name} onChange={e => setForm({...form, name: e.target.value})} className={inp} required /></div>
            <div><label className="block text-xs font-semibold mb-1.5">Code *</label><input value={form.code} onChange={e => setForm({...form, code: e.target.value})} className={inp} required placeholder="e.g. BR01" maxLength={6} /></div>
            <div className="col-span-2"><label className="block text-xs font-semibold mb-1.5">Address</label><input value={form.address} onChange={e => setForm({...form, address: e.target.value})} className={inp} /></div>
            <div><label className="block text-xs font-semibold mb-1.5">Phone</label><input value={form.phone} onChange={e => setForm({...form, phone: e.target.value})} className={inp} /></div>
            <div><label className="block text-xs font-semibold mb-1.5">Manager</label><input value={form.manager} onChange={e => setForm({...form, manager: e.target.value})} className={inp} /></div>
            <div><label className="block text-xs font-semibold mb-1.5">Base Currency</label><select value={form.baseCurrency} onChange={e => setForm({...form, baseCurrency: e.target.value})} className={inp}>{['PKR','USD','AED','GBP','EUR'].map(c => <option key={c} value={c}>{c}</option>)}</select></div>
          </div>
          <div className="flex justify-end gap-3"><button type="button" onClick={() => setShowModal(false)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold">Cancel</button><button type="submit" disabled={saving} className="px-6 py-2.5 rounded-lg bg-gv-primary text-white text-sm font-semibold disabled:opacity-50">{saving ? 'Saving...' : editing ? 'Update' : 'Create'}</button></div>
        </form>
      </Modal>

      <Modal open={showTransfer} onClose={() => setShowTransfer(false)} size="lg">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gv-border"><h2 className="text-lg font-bold">📦 Stock Transfer</h2><button onClick={() => setShowTransfer(false)} className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button></div>
        <form onSubmit={handleTransfer} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold mb-1.5">From Branch *</label><select value={tfForm.sourceBranch} onChange={e => chooseSource(e.target.value)} className={inp} required><option value="">Select</option>{branches.map(b => <option key={b._id} value={b._id}>{b.name} ({b.code})</option>)}</select></div>
            <div><label className="block text-xs font-semibold mb-1.5">To Branch *</label><select value={tfForm.destinationBranch} onChange={e => setTfForm({...tfForm, destinationBranch: e.target.value})} className={inp} required><option value="">Select</option>{branches.filter(b => b._id !== tfForm.sourceBranch).map(b => <option key={b._id} value={b._id}>{b.name} ({b.code})</option>)}</select></div>
          </div>
          <div><div className="flex items-center justify-between mb-2"><p className="text-xs font-bold text-gv-primary uppercase">Products</p><button type="button" onClick={() => setTfItems([...tfItems, { inventory: '', quantity: '' }])} className="text-xs font-semibold text-gv-accent hover:underline">+ Add</button></div>
            {tfItems.map((it, i) => <div key={i} className="grid grid-cols-12 gap-2 items-end mb-2">
              <div className="col-span-8"><select value={it.inventory} onChange={e => { const u = [...tfItems]; u[i].inventory = e.target.value; setTfItems(u) }} className={inp+" !text-xs"}><option value="">Select product</option>{inventory.map(inv => <option key={inv._id} value={inv._id}>{inv.productName}{inv.packagingSize ? ` (${inv.packagingSize})` : ''} — {inv.quantity} {inv.unit}</option>)}</select></div>
              <div className="col-span-3"><input type="number" min="1" value={it.quantity} onChange={e => { const u = [...tfItems]; u[i].quantity = e.target.value; setTfItems(u) }} className={inp+" !text-xs"} placeholder="Qty" /></div>
              <div className="col-span-1">{tfItems.length > 1 && <button type="button" onClick={() => setTfItems(tfItems.filter((_, idx) => idx !== i))} className="p-1 text-red-500"><HiOutlineTrash className="w-4 h-4" /></button>}</div>
            </div>)}</div>
          <div><label className="block text-xs font-semibold mb-1.5">Notes</label><input value={tfForm.notes} onChange={e => setTfForm({...tfForm, notes: e.target.value})} className={inp} /></div>
          <div className="flex justify-end gap-3"><button type="button" onClick={() => setShowTransfer(false)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold">Cancel</button><button type="submit" className="px-6 py-2.5 rounded-lg bg-gv-primary text-white text-sm font-bold">Initiate Transfer</button></div>
        </form>
      </Modal>

      <Modal open={showRate} onClose={() => setShowRate(false)} size="sm">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gv-border"><h2 className="text-lg font-bold">Set Exchange Rate</h2><button onClick={() => setShowRate(false)} className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button></div>
        <form onSubmit={handleRate} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold mb-1.5">From</label><select value={rateForm.fromCurrency} onChange={e => setRateForm({...rateForm, fromCurrency: e.target.value})} className={inp}>{['USD','AED','GBP','EUR','PKR'].map(c => <option key={c}>{c}</option>)}</select></div>
            <div><label className="block text-xs font-semibold mb-1.5">To</label><select value={rateForm.toCurrency} onChange={e => setRateForm({...rateForm, toCurrency: e.target.value})} className={inp}>{['PKR','USD','AED','GBP','EUR'].map(c => <option key={c}>{c}</option>)}</select></div>
          </div>
          <div><label className="block text-xs font-semibold mb-1.5">Rate</label><input type="number" step="0.01" min="0" value={rateForm.rate} onChange={e => setRateForm({...rateForm, rate: e.target.value})} className={inp} required placeholder="e.g. 278.50" /></div>
          <div className="flex justify-end gap-3"><button type="button" onClick={() => setShowRate(false)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold">Cancel</button><button type="submit" className="px-6 py-2.5 rounded-lg bg-gv-primary text-white text-sm font-bold">Save Rate</button></div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!confirmAction}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => confirmAction?.onConfirm()}
        title={confirmAction?.title || 'Are you sure?'}
        message={confirmAction?.message || 'This action cannot be undone.'}
        typeText={confirmAction?.typeText}
        confirmText={confirmAction?.confirmText || 'Confirm'}
      />
    </div>
  )
}
