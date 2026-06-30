import { useState, useEffect, useCallback } from 'react'
import api from '../services/api.js'
import toast from 'react-hot-toast'
import Modal from '../components/Modal.jsx'
import { HiOutlinePlus, HiOutlineSearch, HiOutlineX, HiOutlineDocumentText, HiOutlineCash, HiOutlineTrash, HiOutlineEye, HiOutlinePencil, HiOutlineExclamation } from 'react-icons/hi'

const inp = "w-full px-3.5 py-2.5 rounded-lg border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30"
const fmt = (n) => `₨${(Number(n)||0).toLocaleString()}`

export default function Sales() {
  const [sales, setSales] = useState([])
  const [customers, setCustomers] = useState([])
  const [inventory, setInventory] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [viewSale, setViewSale] = useState(null)
  const [payModal, setPayModal] = useState(null)
  const [payAmt, setPayAmt] = useState('')
  const [customer, setCustomer] = useState('')
  const [custName, setCustName] = useState('')
  const [custPhone, setCustPhone] = useState('')
  const [items, setItems] = useState([{ inventory: '', quantity: '', salePricePerUnit: '', discountPerUnit: '' }])
  const [discount, setDiscount] = useState('')
  const [paymentMode, setPaymentMode] = useState('cash')
  const [paidAmount, setPaidAmount] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [editSale, setEditSale] = useState(null)
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const fetchSales = useCallback(async () => {
    try { const { data } = await api.get('/sales', { params: { search, status: statusFilter } }); setSales(data.sales) }
    catch { toast.error('Failed to load') } finally { setLoading(false) }
  }, [search, statusFilter])

  useEffect(() => {
    api.get('/customers/names').then(r => setCustomers(r.data.customers)).catch(() => {})
    api.get('/inventory').then(r => setInventory(r.data.inventory || [])).catch(() => {})
  }, [])
  useEffect(() => { fetchSales() }, [fetchSales])

  const handleItemChange = (idx, field, val) => {
    const updated = [...items]; updated[idx][field] = val
    if (field === 'inventory' && val) { const inv = inventory.find(i => i._id === val); if (inv) updated[idx].salePricePerUnit = inv.salePricePerUnit || inv.salePrice || '' }
    setItems(updated)
  }
  const addItem = () => setItems([...items, { inventory: '', quantity: '', salePricePerUnit: '', discountPerUnit: '' }])
  const removeItem = (i) => setItems(items.filter((_, idx) => idx !== i))

  const subtotal = items.reduce((s, it) => { const q = Number(it.quantity)||0; const p = Number(it.salePricePerUnit)||0; const d = Number(it.discountPerUnit)||0; return s + q*(p-d) }, 0)
  const totalDisc = Number(discount) || 0
  const grandTotal = subtotal - totalDisc

  const handleSubmit = async (e) => {
    e.preventDefault()
    const validItems = items.filter(i => i.inventory && Number(i.quantity) > 0)
    if (!validItems.length) return toast.error('Add at least one product')
    setSaving(true)
    try {
      await api.post('/sales', { customer: customer || undefined, customerName: custName || undefined, customerPhone: custPhone || undefined, items: validItems, discountAmount: totalDisc, paymentMode, paidAmount: paymentMode === 'partial' ? Number(paidAmount) : undefined, notes })
      toast.success('Sale created!')
      setShowNew(false); setCustomer(''); setCustName(''); setCustPhone(''); setItems([{ inventory:'', quantity:'', salePricePerUnit:'', discountPerUnit:'' }]); setDiscount(''); setPaymentMode('cash'); setPaidAmount(''); setNotes(''); fetchSales()
    } catch (err) { toast.error(err.response?.data?.message || 'Error') } finally { setSaving(false) }
  }

  const handlePay = async () => {
    if (!payAmt || Number(payAmt) <= 0) return toast.error('Enter amount')
    try { await api.post(`/sales/${payModal._id}/pay`, { amount: Number(payAmt), mode: 'cash' }); toast.success('Payment recorded'); setPayModal(null); setPayAmt(''); fetchSales() }
    catch (err) { toast.error(err.response?.data?.message || 'Error') }
  }

  const openEdit = (sale) => {
    setCustName(sale.customerName || '')
    setCustPhone(sale.customerPhone || '')
    setItems(sale.items.map(it => ({ inventory: it.inventory?._id || it.inventory, quantity: String(it.quantity), salePricePerUnit: String(it.salePricePerUnit), discountPerUnit: String(it.discountPerUnit || 0) })))
    setDiscount(String(sale.discountAmount || ''))
    setPaymentMode(sale.paymentMode || 'cash')
    setPaidAmount(String(sale.paidAmount || ''))
    setNotes(sale.notes || '')
    setEditSale(sale)
  }

  const closeEdit = () => {
    setEditSale(null)
    setCustName(''); setCustPhone(''); setItems([{ inventory: '', quantity: '', salePricePerUnit: '', discountPerUnit: '' }]); setDiscount(''); setPaymentMode('cash'); setPaidAmount(''); setNotes('')
  }

  const handleUpdate = async (e) => {
    e.preventDefault()
    const validItems = items.filter(i => i.inventory && Number(i.quantity) > 0)
    if (!validItems.length) return toast.error('Add at least one product')
    setSaving(true)
    try {
      await api.put(`/sales/${editSale._id}`, { customerName: custName || undefined, customerPhone: custPhone || undefined, items: validItems, discountAmount: totalDisc, paymentMode, paidAmount: paymentMode === 'partial' ? Number(paidAmount) : undefined, notes })
      toast.success('Invoice updated!')
      closeEdit(); fetchSales()
    } catch (err) { toast.error(err.response?.data?.message || 'Error updating') } finally { setSaving(false) }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await api.delete(`/sales/${deleteConfirm._id}`)
      toast.success('Invoice deleted!')
      setDeleteConfirm(null); fetchSales()
    } catch (err) { toast.error(err.response?.data?.message || 'Error deleting') } finally { setDeleting(false) }
  }

  const statusColor = (s) => s === 'paid' ? 'bg-emerald-100 text-emerald-700' : s === 'credit' ? 'bg-red-100 text-red-700' : s === 'partial' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-700'

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div><h1 className="text-2xl font-black text-gv-text flex items-center gap-3"><HiOutlineDocumentText className="w-7 h-7 text-gv-accent" />Sales</h1><p className="text-sm text-gv-muted">Create & manage sales invoices</p></div>
        <button onClick={() => setShowNew(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-gv-primary text-white rounded-xl font-semibold text-sm hover:bg-gv-primary-dark transition shadow-lg shadow-gv-primary/20"><HiOutlinePlus className="w-5 h-5" />New Sale</button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-md"><HiOutlineSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gv-muted" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search invoice..." className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-gv-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30" /></div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-4 py-2.5 rounded-xl border border-gv-border bg-white text-sm"><option value="">All Status</option><option value="paid">Paid</option><option value="credit">Credit</option><option value="partial">Partial</option></select>
      </div>

      {loading ? <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-4 border-gv-primary border-t-transparent" /></div>
      : sales.length === 0 ? <div className="bg-white rounded-xl border border-gv-border p-12 text-center"><p className="text-gv-muted">No sales found.</p></div>
      : <div className="bg-white rounded-xl border border-gv-border overflow-hidden shadow-sm"><div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="bg-gv-bg/50"><tr>{['Invoice', 'Customer', 'Items', 'Total', 'Paid', 'Due', 'Status', 'Date', 'Actions'].map(h => <th key={h} className="text-left px-4 py-3 font-semibold text-gv-muted text-xs uppercase tracking-wider">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-gv-border">{sales.map(s => (
          <tr key={s._id} className="hover:bg-gv-bg/30 transition-colors">
            <td className="px-4 py-3 font-bold text-gv-primary">{s.invoiceNumber}</td>
            <td className="px-4 py-3"><p className="font-semibold text-gv-text">{s.customerName}</p><p className="text-xs text-gv-muted">{s.customerPhone}</p></td>
            <td className="px-4 py-3 text-gv-muted">{s.items?.length || 0}</td>
            <td className="px-4 py-3 font-bold text-gv-text">{fmt(s.totalAmount)}</td>
            <td className="px-4 py-3 text-emerald-600 font-semibold">{fmt(s.paidAmount)}</td>
            <td className="px-4 py-3 text-red-600 font-semibold">{fmt((s.totalAmount||0) - (s.paidAmount||0))}</td>
            <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusColor(s.status)}`}>{s.status?.toUpperCase()}</span></td>
            <td className="px-4 py-3 text-xs text-gv-muted">{s.saleDate ? new Date(s.saleDate).toLocaleDateString() : '—'}</td>
            <td className="px-4 py-3"><div className="flex items-center gap-0.5">
              <button onClick={() => setViewSale(s)} className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600" title="View"><HiOutlineEye className="w-4 h-4" /></button>
              <button onClick={() => openEdit(s)} className="p-1.5 rounded-lg hover:bg-amber-50 text-amber-600" title="Edit"><HiOutlinePencil className="w-4 h-4" /></button>
              {(s.status === 'credit' || s.status === 'partial') && <button onClick={() => { setPayModal(s); setPayAmt('') }} className="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-600" title="Collect Payment"><HiOutlineCash className="w-4 h-4" /></button>}
              <button onClick={() => setDeleteConfirm(s)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500" title="Delete"><HiOutlineTrash className="w-4 h-4" /></button>
            </div></td>
          </tr>))}</tbody>
      </table></div></div>}

      {/* New Sale Modal */}
      <Modal open={showNew} onClose={() => setShowNew(false)} size="2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gv-border sticky top-0 bg-white z-10 rounded-t-2xl"><h2 className="text-lg font-bold">🧾 New Sale</h2><button onClick={() => setShowNew(false)} className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button></div>
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-4">
            <p className="text-xs font-bold text-blue-700 uppercase tracking-wider mb-3">👤 Customer</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div><label className="block text-xs font-semibold mb-1.5">Select Customer</label><select value={customer} onChange={e => { setCustomer(e.target.value); const c = customers.find(c => c._id === e.target.value); if (c) setCustName(c.name) }} className={inp}><option value="">Walk-in / New</option>{customers.map(c => <option key={c._id} value={c._id}>{c.name} {c.outstandingBalance > 0 ? `(Owes ${fmt(c.outstandingBalance)})` : ''}</option>)}</select></div>
              <div><label className="block text-xs font-semibold mb-1.5">Name</label><input value={custName} onChange={e => setCustName(e.target.value)} className={inp} placeholder="Customer name" /></div>
              <div><label className="block text-xs font-semibold mb-1.5">Phone</label><input value={custPhone} onChange={e => setCustPhone(e.target.value)} className={inp} placeholder="Optional" /></div>
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-3"><p className="text-xs font-bold text-gv-primary uppercase tracking-wider">📦 Products</p><button type="button" onClick={addItem} className="text-xs font-semibold text-gv-accent hover:underline">+ Add Product</button></div>
            <div className="space-y-3">{items.map((it, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-end bg-gv-bg/30 rounded-lg p-3 border border-gv-border">
                <div className="col-span-4"><label className="block text-[10px] font-semibold mb-1">Product</label><select value={it.inventory} onChange={e => handleItemChange(i, 'inventory', e.target.value)} className={inp + " !text-xs"}><option value="">Select</option>{inventory.map(inv => <option key={inv._id} value={inv._id}>{inv.productName}{inv.packagingSize ? ` (${inv.packagingSize})` : ''} — {inv.quantity} {inv.unit}</option>)}</select></div>
                <div className="col-span-2"><label className="block text-[10px] font-semibold mb-1">Qty</label><input type="number" min="1" value={it.quantity} onChange={e => handleItemChange(i, 'quantity', e.target.value)} className={inp + " !text-xs"} /></div>
                <div className="col-span-2"><label className="block text-[10px] font-semibold mb-1">Price/Unit</label><input type="number" min="0" value={it.salePricePerUnit} onChange={e => handleItemChange(i, 'salePricePerUnit', e.target.value)} className={inp + " !text-xs"} /></div>
                <div className="col-span-2"><label className="block text-[10px] font-semibold mb-1">Disc/Unit</label><input type="number" min="0" value={it.discountPerUnit} onChange={e => handleItemChange(i, 'discountPerUnit', e.target.value)} className={inp + " !text-xs"} placeholder="0" /></div>
                <div className="col-span-1 text-right"><p className="text-xs font-bold text-gv-text">{fmt((Number(it.quantity)||0) * ((Number(it.salePricePerUnit)||0) - (Number(it.discountPerUnit)||0)))}</p></div>
                <div className="col-span-1 text-right">{items.length > 1 && <button type="button" onClick={() => removeItem(i)} className="p-1 rounded hover:bg-red-50 text-red-500"><HiOutlineTrash className="w-4 h-4" /></button>}</div>
              </div>
            ))}</div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-4 space-y-3">
              <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider">💰 Totals</p>
              <div className="flex justify-between text-sm"><span className="text-gv-muted">Subtotal</span><span className="font-bold">{fmt(subtotal)}</span></div>
              <div className="flex items-center justify-between gap-3"><span className="text-sm text-gv-muted">Overall Discount</span><input type="number" min="0" value={discount} onChange={e => setDiscount(e.target.value)} className="w-28 px-2 py-1.5 rounded-lg border border-gv-border text-sm text-right" placeholder="0" /></div>
              <div className="flex justify-between text-lg font-black border-t border-emerald-200 pt-2"><span>Grand Total</span><span className="text-emerald-700">{fmt(grandTotal)}</span></div>
            </div>
            <div className="space-y-3">
              <div><label className="block text-xs font-semibold mb-1.5">Payment Mode</label><select value={paymentMode} onChange={e => setPaymentMode(e.target.value)} className={inp}><option value="cash">Cash (Full Payment)</option><option value="bank_transfer">Bank Transfer</option><option value="credit">Credit / Udhaar (Deferred)</option><option value="partial">Partial Payment</option></select></div>
              {paymentMode === 'partial' && <div><label className="block text-xs font-semibold mb-1.5">Amount Paid Now ₨</label><input type="number" min="0" value={paidAmount} onChange={e => setPaidAmount(e.target.value)} className={inp} />{paidAmount && <p className="text-xs text-red-600 mt-1 font-semibold">Remaining credit: {fmt(grandTotal - Number(paidAmount))}</p>}</div>}
              {(paymentMode === 'credit' || paymentMode === 'partial') && <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 font-semibold">⚠️ Unpaid amount will be added to customer's outstanding balance.</div>}
              <div><label className="block text-xs font-semibold mb-1.5">Notes</label><input value={notes} onChange={e => setNotes(e.target.value)} className={inp} placeholder="Optional" /></div>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowNew(false)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold hover:bg-gv-bg">Cancel</button>
            <button type="submit" disabled={saving} className="px-8 py-3 rounded-xl bg-gv-primary text-white text-sm font-bold hover:bg-gv-primary-dark disabled:opacity-50 shadow-lg shadow-gv-primary/20">{saving ? 'Creating...' : '🧾 Create Sale'}</button>
          </div>
        </form>
      </Modal>

      {/* View Sale Modal */}
      <Modal open={!!viewSale} onClose={() => setViewSale(null)} size="lg">
        {viewSale && <>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gv-border"><h2 className="text-lg font-bold">{viewSale.invoiceNumber}</h2><button onClick={() => setViewSale(null)} className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button></div>
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div><span className="text-gv-muted">Customer:</span> <span className="font-bold">{viewSale.customerName}</span></div>
            <div><span className="text-gv-muted">Date:</span> <span className="font-bold">{new Date(viewSale.saleDate).toLocaleDateString()}</span></div>
            <div><span className="text-gv-muted">Status:</span> <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusColor(viewSale.status)}`}>{viewSale.status?.toUpperCase()}</span></div>
            <div><span className="text-gv-muted">Mode:</span> <span className="font-bold">{viewSale.paymentMode}</span></div>
          </div>
          <table className="w-full text-sm"><thead><tr className="bg-gv-bg/50">{['Product','Qty','Price','Disc','Total'].map(h => <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gv-muted">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-gv-border">{viewSale.items?.map((it, i) => <tr key={i}><td className="px-3 py-2 font-semibold">{it.productName}</td><td className="px-3 py-2">{it.quantity} {it.unit}</td><td className="px-3 py-2">{fmt(it.salePricePerUnit)}</td><td className="px-3 py-2">{fmt(it.discountPerUnit)}</td><td className="px-3 py-2 font-bold">{fmt(it.lineTotal)}</td></tr>)}</tbody>
          </table>
          <div className="flex justify-between text-sm font-bold border-t border-gv-border pt-3"><span>Total: {fmt(viewSale.totalAmount)}</span><span className="text-emerald-600">Paid: {fmt(viewSale.paidAmount)}</span><span className="text-red-600">Due: {fmt((viewSale.totalAmount||0)-(viewSale.paidAmount||0))}</span></div>
        </div>
        </>}
      </Modal>

      {/* Edit Sale Modal */}
      <Modal open={!!editSale} onClose={closeEdit} size="2xl">
        {editSale && <>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gv-border sticky top-0 bg-white z-10 rounded-t-2xl"><h2 className="text-lg font-bold">✏️ Edit Invoice — {editSale.invoiceNumber}</h2><button onClick={closeEdit} className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button></div>
        <form onSubmit={handleUpdate} className="p-6 space-y-6">
          <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-4">
            <p className="text-xs font-bold text-blue-700 uppercase tracking-wider mb-3">👤 Customer</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><label className="block text-xs font-semibold mb-1.5">Name</label><input value={custName} onChange={e => setCustName(e.target.value)} className={inp} placeholder="Customer name" /></div>
              <div><label className="block text-xs font-semibold mb-1.5">Phone</label><input value={custPhone} onChange={e => setCustPhone(e.target.value)} className={inp} placeholder="Optional" /></div>
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-3"><p className="text-xs font-bold text-gv-primary uppercase tracking-wider">📦 Products</p><button type="button" onClick={addItem} className="text-xs font-semibold text-gv-accent hover:underline">+ Add Product</button></div>
            <div className="space-y-3">{items.map((it, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-end bg-gv-bg/30 rounded-lg p-3 border border-gv-border">
                <div className="col-span-4"><label className="block text-[10px] font-semibold mb-1">Product</label><select value={it.inventory} onChange={e => handleItemChange(i, 'inventory', e.target.value)} className={inp + " !text-xs"}><option value="">Select</option>{inventory.map(inv => <option key={inv._id} value={inv._id}>{inv.productName}{inv.packagingSize ? ` (${inv.packagingSize})` : ''} — {inv.quantity} {inv.unit}</option>)}</select></div>
                <div className="col-span-2"><label className="block text-[10px] font-semibold mb-1">Qty</label><input type="number" min="1" value={it.quantity} onChange={e => handleItemChange(i, 'quantity', e.target.value)} className={inp + " !text-xs"} /></div>
                <div className="col-span-2"><label className="block text-[10px] font-semibold mb-1">Price/Unit</label><input type="number" min="0" value={it.salePricePerUnit} onChange={e => handleItemChange(i, 'salePricePerUnit', e.target.value)} className={inp + " !text-xs"} /></div>
                <div className="col-span-2"><label className="block text-[10px] font-semibold mb-1">Disc/Unit</label><input type="number" min="0" value={it.discountPerUnit} onChange={e => handleItemChange(i, 'discountPerUnit', e.target.value)} className={inp + " !text-xs"} placeholder="0" /></div>
                <div className="col-span-1 text-right"><p className="text-xs font-bold text-gv-text">{fmt((Number(it.quantity)||0) * ((Number(it.salePricePerUnit)||0) - (Number(it.discountPerUnit)||0)))}</p></div>
                <div className="col-span-1 text-right">{items.length > 1 && <button type="button" onClick={() => removeItem(i)} className="p-1 rounded hover:bg-red-50 text-red-500"><HiOutlineTrash className="w-4 h-4" /></button>}</div>
              </div>
            ))}</div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-4 space-y-3">
              <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider">💰 Totals</p>
              <div className="flex justify-between text-sm"><span className="text-gv-muted">Subtotal</span><span className="font-bold">{fmt(subtotal)}</span></div>
              <div className="flex items-center justify-between gap-3"><span className="text-sm text-gv-muted">Overall Discount</span><input type="number" min="0" value={discount} onChange={e => setDiscount(e.target.value)} className="w-28 px-2 py-1.5 rounded-lg border border-gv-border text-sm text-right" placeholder="0" /></div>
              <div className="flex justify-between text-lg font-black border-t border-emerald-200 pt-2"><span>Grand Total</span><span className="text-emerald-700">{fmt(grandTotal)}</span></div>
            </div>
            <div className="space-y-3">
              <div><label className="block text-xs font-semibold mb-1.5">Payment Mode</label><select value={paymentMode} onChange={e => setPaymentMode(e.target.value)} className={inp}><option value="cash">Cash (Full Payment)</option><option value="bank_transfer">Bank Transfer</option><option value="credit">Credit / Udhaar (Deferred)</option><option value="partial">Partial Payment</option></select></div>
              {paymentMode === 'partial' && <div><label className="block text-xs font-semibold mb-1.5">Amount Paid Now ₨</label><input type="number" min="0" value={paidAmount} onChange={e => setPaidAmount(e.target.value)} className={inp} />{paidAmount && <p className="text-xs text-red-600 mt-1 font-semibold">Remaining credit: {fmt(grandTotal - Number(paidAmount))}</p>}</div>}
              {(paymentMode === 'credit' || paymentMode === 'partial') && <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 font-semibold">⚠️ Unpaid amount will be added to customer's outstanding balance.</div>}
              <div><label className="block text-xs font-semibold mb-1.5">Notes</label><input value={notes} onChange={e => setNotes(e.target.value)} className={inp} placeholder="Optional" /></div>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={closeEdit} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold hover:bg-gv-bg">Cancel</button>
            <button type="submit" disabled={saving} className="px-8 py-3 rounded-xl bg-amber-600 text-white text-sm font-bold hover:bg-amber-700 disabled:opacity-50 shadow-lg shadow-amber-600/20">{saving ? 'Updating...' : '✏️ Update Invoice'}</button>
          </div>
        </form>
        </>}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal open={!!deleteConfirm} onClose={() => setDeleteConfirm(null)} size="sm">
        {deleteConfirm && <>
        <div className="p-6 text-center space-y-4">
          <div className="mx-auto w-14 h-14 rounded-full bg-red-100 flex items-center justify-center"><HiOutlineExclamation className="w-8 h-8 text-red-600" /></div>
          <div>
            <h3 className="text-lg font-bold text-gv-text">Delete Invoice?</h3>
            <p className="text-sm text-gv-muted mt-1">Are you sure you want to delete <span className="font-bold text-red-600">{deleteConfirm.invoiceNumber}</span>?</p>
            <p className="text-xs text-gv-muted mt-1">This will restore stock and reverse all payments. This action cannot be undone.</p>
          </div>
          <div className="flex justify-center gap-3 pt-2">
            <button onClick={() => setDeleteConfirm(null)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold hover:bg-gv-bg">Cancel</button>
            <button onClick={handleDelete} disabled={deleting} className="px-6 py-2.5 rounded-lg bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-50">{deleting ? 'Deleting...' : 'Delete'}</button>
          </div>
        </div>
        </>}
      </Modal>

      {/* Collect Payment Modal */}
      <Modal open={!!payModal} onClose={() => setPayModal(null)} size="sm">
        {payModal && <>
        <div className="px-6 py-4 border-b border-gv-border"><h2 className="text-lg font-bold">Collect Payment</h2><p className="text-sm text-gv-muted">{payModal.invoiceNumber} · Due: <span className="font-bold text-red-600">{fmt((payModal.totalAmount||0)-(payModal.paidAmount||0))}</span></p></div>
        <div className="p-6 space-y-4">
          <div><label className="block text-xs font-semibold mb-1.5">Amount ₨</label><input type="number" min="0" value={payAmt} onChange={e => setPayAmt(e.target.value)} className={inp} autoFocus /></div>
          <div className="flex justify-end gap-3"><button onClick={() => setPayModal(null)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold">Cancel</button><button onClick={handlePay} className="px-6 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700">Collect</button></div>
        </div>
        </>}
      </Modal>
    </div>
  )
}
