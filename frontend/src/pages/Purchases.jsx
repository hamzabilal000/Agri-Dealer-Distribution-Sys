import { useState, useEffect, useCallback } from 'react'
import api, { ONE_MINUTE } from '../services/api.js'
import toast from 'react-hot-toast'
import Modal from '../components/Modal.jsx'
import { useFormId, savedText, notSavedText } from '../utils/useFormId.js'
import { HiOutlinePlus, HiOutlineSearch, HiOutlineX, HiOutlineShoppingCart, HiOutlineCash, HiOutlineEye, HiOutlineTrash, HiOutlineRefresh } from 'react-icons/hi'

const inp = "w-full px-3.5 py-2.5 rounded-lg border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30"
const fmt = (n) => `₨${(Number(n)||0).toLocaleString()}`

export default function Purchases() {
  const [list, setList] = useState([])
  const [companies, setCompanies] = useState([])
  const [inventory, setInventory] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [viewPO, setViewPO] = useState(null)
  const [payModal, setPayModal] = useState(null)
  const [payAmt, setPayAmt] = useState('')

  const purchaseId = useFormId()
  const paymentId = useFormId()

  const [company, setCompany] = useState('')
  const [items, setItems] = useState([{ inventory: '', quantity: '', purchasePrice: '' }])
  const [paymentMode, setPaymentMode] = useState('cash')
  const [discountAmt, setDiscountAmt] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const fetchPurchases = useCallback(async () => {
    try { const { data } = await api.get('/purchases', { params: { search } }); setList(data.purchases) }
    catch { toast.error('Failed') } finally { setLoading(false) }
  }, [search])

  useEffect(() => {
    api.get('/companies/names').then(r => setCompanies(r.data.companies)).catch(() => {})
    api.get('/inventory').then(r => setInventory(r.data.inventory || [])).catch(() => {})
  }, [])
  useEffect(() => { fetchPurchases() }, [fetchPurchases])

  const handleItemChange = (idx, field, val) => { const u = [...items]; u[idx][field] = val; if (field === 'inventory' && val) { const inv = inventory.find(i => i._id === val); if (inv) u[idx].purchasePrice = inv.purchasePricePerUnit || inv.purchasePrice || '' } setItems(u) }
  const addItem = () => setItems([...items, { inventory: '', quantity: '', purchasePrice: '' }])
  const removeItem = (i) => setItems(items.filter((_, idx) => idx !== i))

  const subtotal = items.reduce((s, it) => s + (Number(it.quantity)||0) * (Number(it.purchasePrice)||0), 0)
  const totalDisc = Number(discountAmt) || 0

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!company) return toast.error('Select company')
    const valid = items.filter(i => i.inventory && Number(i.quantity) > 0)
    if (!valid.length) return toast.error('Add at least one product')
    setSaving(true)
    try {
      const { data } = await api.post('/purchases', { requestId: purchaseId.get(), company, items: valid, paymentMode, discountAmount: totalDisc, notes }, ONE_MINUTE)
      toast.success(savedText(data, 'Purchase created!', data.purchase?.purchaseNumber)); purchaseId.renew(); setShowNew(false); setCompany(''); setItems([{ inventory:'', quantity:'', purchasePrice:'' }]); setPaymentMode('cash'); setDiscountAmt(''); setNotes(''); fetchPurchases()
    } catch (err) { toast.error(notSavedText(err)) } finally { setSaving(false) }
  }

  const handlePay = async () => {
    if (!payAmt || Number(payAmt) <= 0) return toast.error('Enter amount')
    try { const { data } = await api.post(`/purchases/${payModal._id}/pay`, { requestId: paymentId.get(), amount: Number(payAmt), mode: 'cash' }, ONE_MINUTE); toast.success(savedText(data, 'Payment recorded')); paymentId.renew(); setPayModal(null); fetchPurchases() }
    catch (err) { toast.error(notSavedText(err)) }
  }

  const statusColor = (s) => s === 'paid' ? 'bg-emerald-100 text-emerald-700' : s === 'pending' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div><h1 className="text-2xl font-black text-gv-text flex items-center gap-3"><HiOutlineShoppingCart className="w-7 h-7 text-gv-accent" />Purchases</h1><p className="text-sm text-gv-muted">Stock-in from companies</p></div>
        <button onClick={() => { purchaseId.renew(); setShowNew(true) }} className="inline-flex items-center gap-2 px-5 py-2.5 bg-gv-primary text-white rounded-xl font-semibold text-sm hover:bg-gv-primary-dark transition shadow-lg shadow-gv-primary/20"><HiOutlinePlus className="w-5 h-5" />New Purchase</button>
      </div>

      <div className="relative max-w-md"><HiOutlineSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gv-muted" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search PO number..." className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-gv-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30" /></div>

      {loading ? <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-4 border-gv-primary border-t-transparent" /></div>
      : list.length === 0 ? <div className="bg-white rounded-xl border border-gv-border p-12 text-center"><p className="text-gv-muted">No purchases found.</p></div>
      : <div className="bg-white rounded-xl border border-gv-border overflow-hidden shadow-sm"><div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="bg-gv-bg/50"><tr>{['PO #','Company','Items','Total','Paid','Due','Status','Date','Actions'].map(h => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gv-muted uppercase">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-gv-border">{list.map(p => (
          <tr key={p._id} className="hover:bg-gv-bg/30"><td className="px-4 py-3 font-bold text-gv-primary">{p.purchaseNumber}</td><td className="px-4 py-3 font-semibold">{p.companyName}</td><td className="px-4 py-3">{p.items?.length||0}</td><td className="px-4 py-3 font-bold">{fmt(p.totalAmount)}</td><td className="px-4 py-3 text-emerald-600">{fmt(p.paidAmount)}</td><td className="px-4 py-3 text-red-600 font-semibold">{fmt((p.totalAmount||0)-(p.discountAmount||0)-(p.paidAmount||0))}</td>
            <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusColor(p.status)}`}>{p.status?.toUpperCase()}</span></td>
            <td className="px-4 py-3 text-xs text-gv-muted">{p.purchaseDate ? new Date(p.purchaseDate).toLocaleDateString() : '—'}</td>
            <td className="px-4 py-3"><div className="flex gap-0.5">
              <button onClick={async () => { const { data } = await api.get(`/purchases/${p._id}`); setViewPO(data.purchase) }} className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600"><HiOutlineEye className="w-4 h-4" /></button>
              {(p.status === 'pending' || p.status === 'partial') && <button onClick={() => { paymentId.renew(); setPayModal(p); setPayAmt('') }} className="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-600"><HiOutlineCash className="w-4 h-4" /></button>}
            </div></td></tr>))}</tbody>
      </table></div></div>}

      {/* New Purchase Modal */}
      <Modal open={showNew} onClose={() => setShowNew(false)} size="xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gv-border sticky top-0 bg-white z-10 rounded-t-2xl"><h2 className="text-lg font-bold">📦 New Purchase</h2><button onClick={() => setShowNew(false)} className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button></div>
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div><label className="block text-xs font-semibold mb-1.5">Company *</label><select value={company} onChange={e => setCompany(e.target.value)} className={inp} required><option value="">Select</option>{companies.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select></div>
          <div>
            <div className="flex items-center justify-between mb-2"><p className="text-xs font-bold text-gv-primary uppercase">Products</p><button type="button" onClick={addItem} className="text-xs font-semibold text-gv-accent hover:underline">+ Add</button></div>
            {items.map((it, i) => <div key={i} className="grid grid-cols-12 gap-2 items-end bg-gv-bg/30 rounded-lg p-3 border border-gv-border mb-2">
              <div className="col-span-5"><label className="block text-[10px] font-semibold mb-1">Product</label><select value={it.inventory} onChange={e => handleItemChange(i, 'inventory', e.target.value)} className={inp+" !text-xs"}><option value="">Select</option>{inventory.map(inv => <option key={inv._id} value={inv._id}>{inv.productName}{inv.packagingSize ? ` (${inv.packagingSize})` : ''}</option>)}</select></div>
              <div className="col-span-2"><label className="block text-[10px] font-semibold mb-1">Qty</label><input type="number" min="1" value={it.quantity} onChange={e => handleItemChange(i, 'quantity', e.target.value)} className={inp+" !text-xs"} /></div>
              <div className="col-span-2"><label className="block text-[10px] font-semibold mb-1">Price/Unit</label><input type="number" min="0" value={it.purchasePrice} onChange={e => handleItemChange(i, 'purchasePrice', e.target.value)} className={inp+" !text-xs"} /></div>
              <div className="col-span-2 text-right"><p className="text-xs font-bold">{fmt((Number(it.quantity)||0)*(Number(it.purchasePrice)||0))}</p></div>
              <div className="col-span-1">{items.length > 1 && <button type="button" onClick={() => removeItem(i)} className="p-1 rounded hover:bg-red-50 text-red-500"><HiOutlineTrash className="w-4 h-4" /></button>}</div>
            </div>)}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className="block text-xs font-semibold mb-1.5">Discount ₨</label><input type="number" min="0" value={discountAmt} onChange={e => setDiscountAmt(e.target.value)} className={inp} placeholder="0" /></div>
            <div><label className="block text-xs font-semibold mb-1.5">Payment Mode</label><select value={paymentMode} onChange={e => setPaymentMode(e.target.value)} className={inp}><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option><option value="credit">Credit (Company)</option></select></div>
            <div className="flex items-end"><div className="bg-gv-bg rounded-lg p-3 w-full text-center"><p className="text-[10px] font-bold text-gv-muted">TOTAL</p><p className="text-xl font-black text-gv-primary">{fmt(subtotal - totalDisc)}</p></div></div>
          </div>
          {paymentMode === 'credit' && <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 font-semibold">⚠️ Credit purchase will create a payable to this company.</div>}
          <div className="flex justify-end gap-3"><button type="button" onClick={() => setShowNew(false)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold">Cancel</button><button type="submit" disabled={saving} className="px-8 py-3 rounded-xl bg-gv-primary text-white text-sm font-bold hover:bg-gv-primary-dark disabled:opacity-50 shadow-lg shadow-gv-primary/20">{saving ? 'Creating...' : 'Create Purchase'}</button></div>
        </form>
      </Modal>

      {/* View PO */}
      <Modal open={!!viewPO} onClose={() => setViewPO(null)} size="lg">
        {viewPO && <>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gv-border"><h2 className="text-lg font-bold">{viewPO.purchaseNumber}</h2><button onClick={() => setViewPO(null)} className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button></div>
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4 text-sm"><div><span className="text-gv-muted">Company:</span> <span className="font-bold">{viewPO.companyName}</span></div><div><span className="text-gv-muted">Status:</span> <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusColor(viewPO.status)}`}>{viewPO.status?.toUpperCase()}</span></div></div>
          <table className="w-full text-sm"><thead><tr className="bg-gv-bg/50">{['Product','Qty','Price/Unit','Total'].map(h => <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gv-muted">{h}</th>)}</tr></thead><tbody className="divide-y divide-gv-border">{viewPO.items?.map((it, i) => <tr key={i}><td className="px-3 py-2 font-semibold">{it.productName}</td><td className="px-3 py-2">{it.quantity}</td><td className="px-3 py-2">{fmt(it.purchasePrice)}</td><td className="px-3 py-2 font-bold">{fmt(it.totalPrice)}</td></tr>)}</tbody></table>
          <div className="flex justify-between text-sm font-bold border-t border-gv-border pt-3"><span>Total: {fmt(viewPO.totalAmount)}</span><span className="text-emerald-600">Paid: {fmt(viewPO.paidAmount)}</span></div>
        </div>
        </>}
      </Modal>

      {/* Pay Modal */}
      <Modal open={!!payModal} onClose={() => setPayModal(null)} size="sm">
        {payModal && <>
        <div className="px-6 py-4 border-b border-gv-border"><h2 className="text-lg font-bold">Record Payment</h2><p className="text-sm text-gv-muted">{payModal.purchaseNumber} · Due: <span className="font-bold text-red-600">{fmt((payModal.totalAmount||0)-(payModal.discountAmount||0)-(payModal.paidAmount||0))}</span></p></div>
        <div className="p-6 space-y-4"><div><label className="block text-xs font-semibold mb-1.5">Amount ₨</label><input type="number" min="0" value={payAmt} onChange={e => setPayAmt(e.target.value)} className={inp} autoFocus /></div>
          <div className="flex justify-end gap-3"><button onClick={() => setPayModal(null)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold">Cancel</button><button onClick={handlePay} className="px-6 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700">Pay</button></div>
        </div>
        </>}
      </Modal>
    </div>
  )
}
