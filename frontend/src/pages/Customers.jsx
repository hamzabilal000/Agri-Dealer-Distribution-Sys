import { useState, useEffect, useCallback } from 'react'
import api, { ONE_MINUTE } from '../services/api.js'
import { useDebounced } from '../utils/useDebounced.js'
import ListLoading from '../components/ListLoading.jsx'
import toast from 'react-hot-toast'
import Modal from '../components/Modal.jsx'
import { useFormId, savedText, notSavedText } from '../utils/useFormId.js'
import ConfirmModal from '../components/ConfirmModal.jsx'
import { HiOutlinePlus, HiOutlineSearch, HiOutlinePencil, HiOutlineTrash, HiOutlineX, HiOutlineUsers, HiOutlineCash } from 'react-icons/hi'

const empty = { name:'', phone:'', email:'', address:'', cnic:'', type:'regular', creditLimit:'', notes:'' }
const inp = "w-full px-3.5 py-2.5 rounded-lg border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30"

export default function Customers() {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const find = useDebounced(search)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(empty)
  const [saving, setSaving] = useState(false)
  const [payModal, setPayModal] = useState(null)
  const [payAmt, setPayAmt] = useState('')
  const [payMode, setPayMode] = useState('cash')
  const paymentId = useFormId()
  const customerId = useFormId()
  const [deleteTarget, setDeleteTarget] = useState(null)

  const fetch = useCallback(async () => {
    try { const { data } = await api.get('/customers', { params: { search: find } }); setList(data.customers) }
    catch { toast.error('Failed') } finally { setLoading(false) }
  }, [find])
  useEffect(() => { fetch() }, [fetch])

  const handleSubmit = async (e) => {
    e.preventDefault(); if (!form.name) return toast.error('Name required')
    setSaving(true)
    try {
      if (editing) { await api.put(`/customers/${editing}`, form); toast.success('Updated') }
      else { const { data } = await api.post('/customers', { ...form, requestId: customerId.get() }, ONE_MINUTE); toast.success(savedText(data, 'Added')) }
      setShowModal(false); setForm(empty); setEditing(null); fetch()
    } catch (err) { toast.error(editing ? err.response?.data?.message || 'Error' : notSavedText(err)) } finally { setSaving(false) }
  }

  const handleEdit = (c) => { setForm({ name: c.name, phone: c.phone||'', email: c.email||'', address: c.address||'', cnic: c.cnic||'', type: c.type||'regular', creditLimit: c.creditLimit||'', notes: c.notes||'' }); setEditing(c._id); setShowModal(true) }
  const handleDelete = async () => { await api.delete(`/customers/${deleteTarget._id}`, ONE_MINUTE); toast.success('Deleted'); fetch() }

  const handleCollect = async () => {
    if (!payAmt || Number(payAmt) <= 0) return toast.error('Enter amount')
    try {
      const { data } = await api.post('/accounts/collect-payment', { requestId: paymentId.get(), customerId: payModal._id, amount: Number(payAmt), mode: payMode }, ONE_MINUTE)
      toast.success(savedText(data, 'Payment collected')); paymentId.renew(); setPayModal(null); setPayAmt(''); fetch()
    } catch (err) { toast.error(notSavedText(err)) }
  }

  const fmt = (n) => `₨${(Number(n)||0).toLocaleString()}`

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div><h1 className="text-2xl font-black text-gv-text flex items-center gap-3"><HiOutlineUsers className="w-7 h-7 text-gv-accent" />Customers</h1><p className="text-sm text-gv-muted">Manage customers & credit balances</p></div>
        <button onClick={() => { customerId.renew(); setForm(empty); setEditing(null); setShowModal(true) }} className="inline-flex items-center gap-2 px-5 py-2.5 bg-gv-primary text-white rounded-xl font-semibold text-sm hover:bg-gv-primary-dark transition shadow-lg shadow-gv-primary/20"><HiOutlinePlus className="w-5 h-5" />Add Customer</button>
      </div>

      <div className="relative max-w-md"><HiOutlineSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gv-muted" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search customers..." className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-gv-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30" /></div>

      {loading ? <ListLoading />
      : list.length === 0 ? <div className="bg-white rounded-xl border border-gv-border p-12 text-center"><p className="text-gv-muted">No customers found.</p></div>
      : <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {list.map((c, i) => (
          <div key={c._id} className={`bg-white rounded-xl border border-gv-border p-5 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 group stagger-${Math.min(i+1, 8)}`}>
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gv-primary/10 flex items-center justify-center group-hover:scale-110 transition-transform duration-300"><span className="text-gv-primary font-bold">{c.name[0]?.toUpperCase()}</span></div>
                <div><h3 className="font-bold text-gv-text">{c.name}</h3><p className="text-xs text-gv-muted">{c.phone || 'No phone'}</p></div>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${c.type === 'dealer' ? 'bg-purple-100 text-purple-700' : c.type === 'regular' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>{c.type}</span>
            </div>
            {c.address && <p className="text-xs text-gv-muted mb-2 truncate">📍 {c.address}</p>}
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-gv-border">
              <div><p className="text-[10px] font-bold text-gv-muted uppercase">Outstanding</p><p className={`text-lg font-black ${c.outstandingBalance > 0 ? 'text-red-600' : 'text-emerald-600'}`}>{fmt(c.outstandingBalance)}</p></div>
              <div className="flex items-center gap-1">
                {c.outstandingBalance > 0 && <button onClick={() => { paymentId.renew(); setPayModal(c); setPayAmt('') }} className="p-2 rounded-lg hover:bg-emerald-50 text-emerald-600 transition-colors" title="Collect Payment"><HiOutlineCash className="w-4 h-4" /></button>}
                <button title="Edit" onClick={() => handleEdit(c)} className="p-2 rounded-lg hover:bg-blue-50 text-blue-600 transition-colors"><HiOutlinePencil className="w-4 h-4" /></button>
                <button title="Delete" onClick={() => setDeleteTarget(c)} className="p-2 rounded-lg hover:bg-red-50 text-red-500 transition-colors"><HiOutlineTrash className="w-4 h-4" /></button>
              </div>
            </div>
          </div>
        ))}
      </div>}

      {/* Add/Edit Modal */}
      <Modal open={showModal} onClose={() => setShowModal(false)} size="md">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gv-border"><h2 className="text-lg font-bold">{editing ? 'Edit' : 'Add'} Customer</h2><button onClick={() => setShowModal(false)} className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button></div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><label className="block text-xs font-semibold mb-1.5">Name *</label><input value={form.name} onChange={e => setForm({...form, name: e.target.value})} className={inp} required /></div>
            <div><label className="block text-xs font-semibold mb-1.5">Phone</label><input value={form.phone} onChange={e => setForm({...form, phone: e.target.value})} className={inp} /></div>
            <div><label className="block text-xs font-semibold mb-1.5">Type</label><select value={form.type} onChange={e => setForm({...form, type: e.target.value})} className={inp}><option value="regular">Regular</option><option value="dealer">Dealer</option><option value="walk-in">Walk-in</option></select></div>
            <div className="col-span-2"><label className="block text-xs font-semibold mb-1.5">Address</label><input value={form.address} onChange={e => setForm({...form, address: e.target.value})} className={inp} /></div>
            <div><label className="block text-xs font-semibold mb-1.5">CNIC</label><input value={form.cnic} onChange={e => setForm({...form, cnic: e.target.value})} className={inp} /></div>
            <div><label className="block text-xs font-semibold mb-1.5">Credit Limit ₨</label><input type="number" min="0" value={form.creditLimit} onChange={e => setForm({...form, creditLimit: e.target.value})} className={inp} /></div>
            <div className="col-span-2"><label className="block text-xs font-semibold mb-1.5">Notes</label><input value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} className={inp} /></div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowModal(false)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold hover:bg-gv-bg">Cancel</button>
            <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-lg bg-gv-primary text-white text-sm font-semibold hover:bg-gv-primary-dark disabled:opacity-50">{saving ? 'Saving...' : editing ? 'Update' : 'Add'}</button>
          </div>
        </form>
      </Modal>

      {/* Collect Payment Modal */}
      <Modal open={!!payModal} onClose={() => setPayModal(null)} size="sm">
        {payModal && <>
        <div className="px-6 py-4 border-b border-gv-border"><h2 className="text-lg font-bold">Collect Payment</h2><p className="text-sm text-gv-muted mt-1">From: <span className="font-semibold text-gv-text">{payModal.name}</span> · Outstanding: <span className="font-bold text-red-600">{fmt(payModal.outstandingBalance)}</span></p></div>
        <div className="p-6 space-y-4">
          <div><label className="block text-xs font-semibold mb-1.5">Amount ₨</label><input type="number" min="0" max={payModal.outstandingBalance} value={payAmt} onChange={e => setPayAmt(e.target.value)} className={inp} autoFocus /></div>
          <div><label className="block text-xs font-semibold mb-1.5">Mode</label><select value={payMode} onChange={e => setPayMode(e.target.value)} className={inp}><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option></select></div>
          <div className="flex justify-end gap-3"><button onClick={() => setPayModal(null)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold hover:bg-gv-bg">Cancel</button><button onClick={handleCollect} className="px-6 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700">Collect</button></div>
        </div>
        </>}
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        typeText="DELETE"
        title={`Delete customer "${deleteTarget?.name}"?`}
        message="This customer will be hidden from your lists. Old bills will stay."
      />
    </div>
  )
}
