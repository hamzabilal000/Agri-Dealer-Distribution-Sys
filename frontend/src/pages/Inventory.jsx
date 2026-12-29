import { useState, useEffect, useCallback } from 'react'
import api, { ONE_MINUTE } from '../services/api.js'
import { useDebounced } from '../utils/useDebounced.js'
import { showDate } from '../utils/date.js'
import ListLoading from '../components/ListLoading.jsx'
import toast from 'react-hot-toast'
import Modal from '../components/Modal.jsx'
import ConfirmModal from '../components/ConfirmModal.jsx'
import { useFormId, savedText, notSavedText } from '../utils/useFormId.js'
import { HiOutlinePlus, HiOutlineSearch, HiOutlinePencil, HiOutlineTrash, HiOutlineX, HiOutlineArrowUp, HiOutlineArrowDown, HiOutlineAdjustments } from 'react-icons/hi'

const emptyForm = { company:'', productName:'', productType:'', packagingSize:'', packagingForm:'', chemicalType:'', activeIngredient:'', targetCrops:'', targetIssues:'', dosePerAcreValue:'', dosePerAcreUnit:'', applicationMethod:'', safetyNotes:'', batchNumber:'', manufactureDate:'', expiryDate:'', purchasePricePerUnit:'', salePricePerUnit:'', quantity:'', unit:'pcs', lowStockThreshold:'10', purchaseMode:'debit', notes:'' }

const inp = "w-full px-3.5 py-2.5 rounded-lg border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30"

export default function Inventory() {
  const [items, setItems] = useState([])
  const [companies, setCompanies] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const find = useDebounced(search)
  const [filterCompany, setFilterCompany] = useState('')
  const [filterLowStock, setFilterLowStock] = useState(false)
  const [filterUnfinished, setFilterUnfinished] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [stockModal, setStockModal] = useState(null)
  const [stockQty, setStockQty] = useState('')
  const [stockReason, setStockReason] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const productId = useFormId()
  const stockId = useFormId()

  const [register, setRegister] = useState(null) // products of the paper register, until they are loaded
  const [askRegister, setAskRegister] = useState(false)
  const [loadingRegister, setLoadingRegister] = useState(false)

  const fetchInventory = useCallback(async () => {
    try {
      const params = { search: find }
      if (filterCompany) params.company = filterCompany
      if (filterLowStock) params.lowStock = 'true'
      if (filterUnfinished) params.unfinished = 'true'
      const { data } = await api.get('/inventory', { params })
      setItems(data.inventory)
    } catch { toast.error('Failed to load inventory') }
    finally { setLoading(false) }
  }, [find, filterCompany, filterLowStock, filterUnfinished])

  useEffect(() => { api.get('/inventory/register').then(r => setRegister(r.data)).catch(() => {}) }, [])
  useEffect(() => { api.get('/companies/names').then(r => setCompanies(r.data.companies)).catch(() => {}) }, [])
  useEffect(() => { fetchInventory() }, [fetchInventory])

  // Auto-calculate totals
  const qty = Number(form.quantity) || 0
  const ppUnit = Number(form.purchasePricePerUnit) || 0
  const spUnit = Number(form.salePricePerUnit) || 0
  const totalPurchase = qty * ppUnit
  const totalSale = qty * spUnit
  const profitPerUnit = spUnit - ppUnit
  const totalProfit = qty * profitPerUnit

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.company || !form.productName || !form.purchasePricePerUnit || !form.salePricePerUnit || form.quantity === '') return toast.error('Fill all required fields')
    setSaving(true)
    try {
      const splitList = (val) => Array.isArray(val) ? val : String(val || '').split(',').map(s => s.trim()).filter(Boolean)
      const payload = {
        ...form,
        activeIngredient: form.activeIngredient || form.chemicalType || '',
        targetCrops: splitList(form.targetCrops),
        targetIssues: splitList(form.targetIssues),
        dosePerAcreValue: Number(form.dosePerAcreValue) || 0,
        dosePerAcreUnit: form.dosePerAcreUnit || '',
        purchasePricePerUnit: ppUnit,
        salePricePerUnit: spUnit,
        purchasePrice: totalPurchase,
        salePrice: totalSale,
        quantity: qty,
        lowStockThreshold: Number(form.lowStockThreshold) || 10,
      }
      if (editing) { await api.put(`/inventory/${editing}`, payload); toast.success('Item updated') }
      else { const { data } = await api.post('/inventory', { ...payload, requestId: productId.get() }, ONE_MINUTE); toast.success(savedText(data, 'Item added')); productId.renew() }
      setShowModal(false); setForm(emptyForm); setEditing(null); fetchInventory()
    } catch (err) { toast.error(editing ? err.response?.data?.message || 'Error saving' : notSavedText(err)) }
    finally { setSaving(false) }
  }

  const handleEdit = (item) => {
    setForm({
      company: item.company?._id || item.company,
      productName: item.productName,
      productType: item.productType||'',
      packagingSize: item.packagingSize||'',
      packagingForm: item.packagingForm||'',
      chemicalType: item.chemicalType||'',
      activeIngredient: item.activeIngredient || item.chemicalType || '',
      targetCrops: Array.isArray(item.targetCrops) ? item.targetCrops.join(', ') : '',
      targetIssues: Array.isArray(item.targetIssues) ? item.targetIssues.join(', ') : '',
      dosePerAcreValue: item.dosePerAcreValue || '',
      dosePerAcreUnit: item.dosePerAcreUnit || '',
      applicationMethod: item.applicationMethod || '',
      safetyNotes: item.safetyNotes || '',
      batchNumber: item.batchNumber||'',
      manufactureDate: item.manufactureDate ? item.manufactureDate.split('T')[0] : '',
      expiryDate: item.expiryDate ? item.expiryDate.split('T')[0] : '',
      purchasePricePerUnit: item.purchasePricePerUnit || item.purchasePrice || '',
      salePricePerUnit: item.salePricePerUnit || item.salePrice || '',
      quantity: item.quantity,
      unit: item.unit,
      lowStockThreshold: item.lowStockThreshold,
      purchaseMode: item.purchaseMode||'debit',
      notes: item.notes||'',
    })
    setEditing(item._id); setShowModal(true)
  }

  const loadRegister = async () => {
    setLoadingRegister(true)
    try {
      const { data } = await api.post('/inventory/register', { remove: register.old.length })
      toast.success(data.message); setRegister(null); fetchInventory()
      api.get('/companies/names').then(r => setCompanies(r.data.companies)).catch(() => {})
    } catch (err) { toast.error(err.response?.data?.message || 'Could not load the register') }
    finally { setLoadingRegister(false) }
  }

  const handleDelete = async () => { await api.delete(`/inventory/${deleteTarget._id}`, ONE_MINUTE); toast.success('Deleted'); fetchInventory() }

  const openStock = (id, type) => { stockId.renew(); setStockModal({ id, type }) }

  const handleStock = async () => {
    if (!stockQty || Number(stockQty) <= 0) return toast.error('Enter valid quantity')
    try {
      const [path, field] = { in: ['stock-in', 'quantity'], out: ['stock-out', 'quantity'] }[stockModal.type] || ['adjust', 'newQuantity']
      const { data } = await api.post(`/inventory/${stockModal.id}/${path}`, { requestId: stockId.get(), [field]: Number(stockQty), reason: stockReason }, ONE_MINUTE)
      toast.success(savedText(data, 'Stock updated')); stockId.renew(); setStockModal(null); setStockQty(''); setStockReason(''); fetchInventory()
    } catch (err) { toast.error(notSavedText(err)) }
  }

  const badge = (item) => {
    if (item.isExpired) return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700">EXPIRED</span>
    if (!item.salePricePerUnit && !item.salePrice) return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-700 whitespace-nowrap">SET PRICE</span>
    if (item.isLowStock) return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">LOW</span>
    if (item.isExpiringSoon) return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-700">EXPIRING</span>
    return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">OK</span>
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div><h1 className="text-2xl font-black text-gv-text">Inventory</h1><p className="text-sm text-gv-muted">Manage stock & products</p></div>
        <button onClick={() => { productId.renew(); setForm(emptyForm); setEditing(null); setShowModal(true) }} className="inline-flex items-center gap-2 px-5 py-2.5 bg-gv-primary text-white rounded-xl font-semibold text-sm hover:bg-gv-primary-dark transition shadow-lg shadow-gv-primary/20"><HiOutlinePlus className="w-5 h-5" /> Add Item</button>
      </div>

      {register && !register.loaded && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="text-sm text-amber-900"><strong>{register.total} products from your khata register are ready.</strong> They will replace the {register.old.length} products shown below.</p>
          <button onClick={() => setAskRegister(true)} disabled={loadingRegister} className="shrink-0 px-4 py-2 rounded-xl bg-gv-primary text-white text-sm font-bold hover:bg-gv-primary-dark transition disabled:opacity-60">{loadingRegister ? 'Loading...' : 'Load register products'}</button>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-md"><HiOutlineSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gv-muted" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search products..." className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-gv-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30" /></div>
        <select value={filterCompany} onChange={e => setFilterCompany(e.target.value)} className="px-4 py-2.5 rounded-xl border border-gv-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30"><option value="">All Companies</option>{companies.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
        <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gv-border bg-white text-sm cursor-pointer hover:bg-gv-bg"><input type="checkbox" checked={filterLowStock} onChange={e => setFilterLowStock(e.target.checked)} className="rounded" /><span className="font-medium">Low Stock Only</span></label>
        <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gv-border bg-white text-sm cursor-pointer hover:bg-gv-bg"><input type="checkbox" checked={filterUnfinished} onChange={e => setFilterUnfinished(e.target.checked)} className="rounded" /><span className="font-medium">Price missing</span></label>
      </div>

      {/* Table */}
      {loading ? <ListLoading />
      : items.length === 0 ? <div className="bg-white rounded-xl border border-gv-border p-12 text-center"><p className="text-gv-muted">No items found.</p></div>
      : <div className="bg-white rounded-xl border border-gv-border overflow-hidden shadow-sm"><div className="overflow-x-auto"><table className="w-full text-[13px] table-fixed min-w-[900px]">
        <colgroup><col style={{ width: '19%' }} /><col style={{ width: '11%' }} /><col style={{ width: '10%' }} /><col style={{ width: '9%' }} /><col style={{ width: '10%' }} /><col style={{ width: '10%' }} /><col style={{ width: '8%' }} /><col style={{ width: '7%' }} /><col style={{ width: '16%' }} /></colgroup>
        <thead className="bg-gv-bg/50"><tr>{['Product', 'Company', 'Size/Form', 'Qty', 'Cost / Sale', 'Total Value', 'Expiry', 'Status', 'Actions'].map(h => <th key={h} className="text-left px-2.5 py-2.5 font-semibold text-gv-muted text-[11px] uppercase tracking-wide">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-gv-border">{items.map(item => (
          <tr key={item._id} className="hover:bg-gv-bg/30 transition-colors">
            <td className="px-2.5 py-2.5 align-top"><p className="font-bold text-gv-text leading-tight break-words">{item.productName}</p><p className="text-[11px] text-gv-muted truncate" title={item.chemicalType || item.productType || ''}>{item.chemicalType || item.productType || ''}</p></td>
            <td className="px-2.5 py-2.5 text-gv-muted align-top break-words">{item.companyName}</td>
            <td className="px-2.5 py-2.5 text-gv-muted align-top break-words">{item.packagingSize || '—'}{item.packagingForm ? ` · ${item.packagingForm}` : ''}</td>
            <td className="px-2.5 py-2.5 font-bold text-gv-text align-top">{item.quantity} <span className="font-medium text-gv-muted text-xs">{item.unit}</span></td>
            <td className="px-2.5 py-2.5 align-top"><p className="text-gv-muted text-xs">₨{item.purchasePricePerUnit || item.purchasePrice}</p><p className="text-gv-text font-semibold">₨{item.salePricePerUnit || item.salePrice}</p></td>
            <td className="px-2.5 py-2.5 text-gv-text font-semibold align-top">₨{((item.salePricePerUnit || item.salePrice) * item.quantity).toLocaleString()}</td>
            <td className="px-2.5 py-2.5 text-gv-muted text-xs align-top">{showDate(item.expiryDate)}</td>
            <td className="px-2.5 py-2.5 align-top">{badge(item)}</td>
            <td className="px-2 py-2.5 align-top"><div className="flex items-center">
              <button onClick={() => openStock(item._id, 'in')} className="p-1 rounded-lg hover:bg-emerald-50 text-emerald-600" title="Stock IN"><HiOutlineArrowUp className="w-4 h-4" /></button>
              <button onClick={() => openStock(item._id, 'out')} className="p-1 rounded-lg hover:bg-red-50 text-red-500" title="Stock OUT"><HiOutlineArrowDown className="w-4 h-4" /></button>
              <button onClick={() => openStock(item._id, 'adjust')} className="p-1 rounded-lg hover:bg-amber-50 text-amber-600" title="Adjust"><HiOutlineAdjustments className="w-4 h-4" /></button>
              <button onClick={() => handleEdit(item)} title="Edit" className="p-1 rounded-lg hover:bg-blue-50 text-blue-600"><HiOutlinePencil className="w-4 h-4" /></button>
              <button onClick={() => setDeleteTarget(item)} title="Delete" className="p-1 rounded-lg hover:bg-red-50 text-red-500"><HiOutlineTrash className="w-4 h-4" /></button>
            </div></td>
          </tr>))}</tbody>
      </table></div></div>}

      <Modal open={showModal} onClose={() => setShowModal(false)} size="xl">
          <div className="flex items-center justify-between px-6 py-4 border-b border-gv-border">
            <h2 className="text-lg font-bold">{editing ? 'Edit Item' : 'Add Inventory Item'}</h2>
            <button onClick={() => setShowModal(false)} className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button>
          </div>
          <form onSubmit={handleSubmit} className="p-6 space-y-6">

            {/* Section 1: Product Info */}
            <div>
              <h3 className="text-xs font-bold text-gv-primary uppercase tracking-wider mb-3 flex items-center gap-2"><span className="w-6 h-6 rounded-full bg-gv-primary text-white flex items-center justify-center text-[10px] font-black">1</span> Product Information</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div><label className="block text-xs font-semibold mb-1.5">Company *</label><select value={form.company} onChange={e => setForm({...form, company: e.target.value})} className={inp} required><option value="">Select Company</option>{companies.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select></div>
                <div><label className="block text-xs font-semibold mb-1.5">Product Name *</label><input value={form.productName} onChange={e => setForm({...form, productName: e.target.value})} className={inp} required placeholder="e.g. Confidor" /></div>
                <div><label className="block text-xs font-semibold mb-1.5">Product Type</label><input value={form.productType} onChange={e => setForm({...form, productType: e.target.value})} className={inp} placeholder="e.g. Insecticide, Herbicide" /></div>
                <div><label className="block text-xs font-semibold mb-1.5">Chemical / Active Ingredient</label><input value={form.chemicalType} onChange={e => setForm({...form, chemicalType: e.target.value})} className={inp} placeholder="e.g. Imidacloprid" /></div>
              </div>
            </div>

            {/* Section 2: Variant / Packaging */}
            <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-4">
              <h3 className="text-xs font-bold text-blue-700 uppercase tracking-wider mb-3 flex items-center gap-2"><span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] font-black">2</span> Variant / Packaging <span className="font-normal normal-case text-blue-500">— Same product, different sizes</span></h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div><label className="block text-xs font-semibold mb-1.5 text-blue-800">Packaging Size</label><input value={form.packagingSize} onChange={e => setForm({...form, packagingSize: e.target.value})} className={inp} placeholder="e.g. 500ml, 1L, 250g, 1kg" /></div>
                <div><label className="block text-xs font-semibold mb-1.5 text-blue-800">Form</label><select value={form.packagingForm} onChange={e => setForm({...form, packagingForm: e.target.value})} className={inp}>
                  <option value="">Select Form</option>
                  {['liquid','powder','granules','tablet','emulsion','other'].map(f => <option key={f} value={f}>{f.charAt(0).toUpperCase()+f.slice(1)}</option>)}
                </select></div>
                <div><label className="block text-xs font-semibold mb-1.5 text-blue-800">Batch Number</label><input value={form.batchNumber} onChange={e => setForm({...form, batchNumber: e.target.value})} className={inp} placeholder="Optional" /></div>
              </div>
            </div>

            {/* Section 3: Quantity */}
            <div>
              <h3 className="text-xs font-bold text-gv-primary uppercase tracking-wider mb-3 flex items-center gap-2"><span className="w-6 h-6 rounded-full bg-gv-primary text-white flex items-center justify-center text-[10px] font-black">3</span> Quantity & Dates</h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div><label className="block text-xs font-semibold mb-1.5">Quantity (items) *</label><input type="number" min="0" value={form.quantity} onChange={e => setForm({...form, quantity: e.target.value})} className={inp} required placeholder="e.g. 50" /></div>
                <div><label className="block text-xs font-semibold mb-1.5">Unit</label><select value={form.unit} onChange={e => setForm({...form, unit: e.target.value})} className={inp}>{['pcs','bottles','bags','packets','kg','ltr','ml','grams'].map(u => <option key={u} value={u}>{u}</option>)}</select></div>
                <div><label className="block text-xs font-semibold mb-1.5">Manufacture Date</label><input type="date" value={form.manufactureDate} onChange={e => setForm({...form, manufactureDate: e.target.value})} className={inp} /></div>
                <div><label className="block text-xs font-semibold mb-1.5">Expiry Date</label><input type="date" value={form.expiryDate} onChange={e => setForm({...form, expiryDate: e.target.value})} className={inp} /></div>
              </div>
            </div>

            {/* Section 4: Pricing — THE KEY SECTION */}
            <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-4">
              <h3 className="text-xs font-bold text-emerald-700 uppercase tracking-wider mb-3 flex items-center gap-2"><span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-black">4</span> Pricing</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white rounded-lg border border-emerald-200 p-4">
                  <p className="text-[10px] font-bold text-emerald-600 uppercase mb-3 tracking-wider">💰 Per Single Item Price</p>
                  <div className="space-y-3">
                    <div><label className="block text-xs font-semibold mb-1">Purchase Price / Unit ₨ *</label><input type="number" min="0" step="0.01" value={form.purchasePricePerUnit} onChange={e => setForm({...form, purchasePricePerUnit: e.target.value})} className={inp + " !bg-white"} required placeholder="Price you bought 1 item for" /></div>
                    <div><label className="block text-xs font-semibold mb-1">Sale Price / Unit ₨ *</label><input type="number" min="0" step="0.01" value={form.salePricePerUnit} onChange={e => setForm({...form, salePricePerUnit: e.target.value})} className={inp + " !bg-white"} required placeholder="Price you sell 1 item for" /></div>
                  </div>
                </div>
                <div className="bg-white rounded-lg border border-emerald-200 p-4">
                  <p className="text-[10px] font-bold text-emerald-600 uppercase mb-3 tracking-wider">📊 Auto-Calculated Totals</p>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center py-2 border-b border-gv-border"><span className="text-xs text-gv-muted">Total Purchase Cost</span><span className="text-sm font-bold text-gv-text">₨{totalPurchase.toLocaleString()}</span></div>
                    <div className="flex justify-between items-center py-2 border-b border-gv-border"><span className="text-xs text-gv-muted">Total Sale Value</span><span className="text-sm font-bold text-gv-text">₨{totalSale.toLocaleString()}</span></div>
                    <div className="flex justify-between items-center py-2 border-b border-gv-border"><span className="text-xs text-gv-muted">Profit / Unit</span><span className={`text-sm font-bold ${profitPerUnit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>₨{profitPerUnit.toLocaleString()}</span></div>
                    <div className="flex justify-between items-center py-2"><span className="text-xs font-semibold text-gv-text">Total Profit</span><span className={`text-lg font-black ${totalProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>₨{totalProfit.toLocaleString()}</span></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 5: Settings */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div><label className="block text-xs font-semibold mb-1.5">Low Stock Alert</label><input type="number" min="0" value={form.lowStockThreshold} onChange={e => setForm({...form, lowStockThreshold: e.target.value})} className={inp} /></div>
              <div><label className="block text-xs font-semibold mb-1.5">Purchase Mode</label><select value={form.purchaseMode} onChange={e => setForm({...form, purchaseMode: e.target.value})} className={inp}><option value="debit">Cash (Debit)</option><option value="credit">Credit</option><option value="both">Both</option></select></div>
              <div><label className="block text-xs font-semibold mb-1.5">Notes</label><input value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} className={inp} placeholder="Optional" /></div>
            </div>

            {/* Section 6: Agronomy & AI Dosage (Optional) */}
            <div className="bg-gv-bg/60 border border-gv-border rounded-xl p-4 space-y-4">
              <h3 className="text-xs font-bold text-gv-primary uppercase tracking-wider flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-gv-accent text-white flex items-center justify-center text-[10px] font-black">5</span>
                Agronomy &amp; AI Dosage <span className="font-normal normal-case text-gv-muted">— Powers AI recommendations &amp; killa/acre math</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div><label className="block text-xs font-semibold mb-1.5">Active Ingredient</label><input value={form.activeIngredient} onChange={e => setForm({...form, activeIngredient: e.target.value})} className={inp + " !bg-white"} placeholder="e.g. Imidacloprid 20% SL" /></div>
                <div><label className="block text-xs font-semibold mb-1.5">Dose / Acre (Killa)</label><input type="number" min="0" step="0.1" value={form.dosePerAcreValue} onChange={e => setForm({...form, dosePerAcreValue: e.target.value})} className={inp + " !bg-white"} placeholder="e.g. 250" /></div>
                <div><label className="block text-xs font-semibold mb-1.5">Dose Unit</label><select value={form.dosePerAcreUnit} onChange={e => setForm({...form, dosePerAcreUnit: e.target.value})} className={inp + " !bg-white"}><option value="">Select Unit</option>{['ml','grams','ltr','kg','bags','packets'].map(u => <option key={u} value={u}>{u}</option>)}</select></div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div><label className="block text-xs font-semibold mb-1.5">Target Crops (comma-separated)</label><input value={form.targetCrops} onChange={e => setForm({...form, targetCrops: e.target.value})} className={inp + " !bg-white"} placeholder="e.g. Cotton, Wheat, Chili, Rice" /></div>
                <div><label className="block text-xs font-semibold mb-1.5">Target Diseases / Pests (comma-separated)</label><input value={form.targetIssues} onChange={e => setForm({...form, targetIssues: e.target.value})} className={inp + " !bg-white"} placeholder="e.g. Whitefly, Aphid, Yellow Rust" /></div>
                <div><label className="block text-xs font-semibold mb-1.5">Application Method</label><input value={form.applicationMethod} onChange={e => setForm({...form, applicationMethod: e.target.value})} className={inp + " !bg-white"} placeholder="e.g. Foliar spray in 100L water/acre" /></div>
                <div><label className="block text-xs font-semibold mb-1.5">Safety &amp; PHI Notes</label><input value={form.safetyNotes} onChange={e => setForm({...form, safetyNotes: e.target.value})} className={inp + " !bg-white"} placeholder="e.g. Wear mask; PHI 14 days" /></div>
              </div>
            </div>

            {form.purchaseMode !== 'debit' && <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">⚠️ Credit purchase will create a payable record against the selected company.</div>}

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold hover:bg-gv-bg">Cancel</button>
              <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-lg bg-gv-primary text-white text-sm font-semibold hover:bg-gv-primary-dark disabled:opacity-50">{saving ? 'Saving...' : editing ? 'Update' : 'Add Item'}</button>
            </div>
          </form>
      </Modal>

      {/* Stock Modal */}
      <Modal open={!!stockModal} onClose={() => { setStockModal(null); setStockQty(''); setStockReason('') }} size="sm">
        {stockModal && <>
        <div className="px-6 py-4 border-b border-gv-border"><h2 className="text-lg font-bold">Stock {stockModal.type === 'in' ? 'IN' : stockModal.type === 'out' ? 'OUT' : 'Adjustment'}</h2></div>
        <div className="p-6 space-y-4">
          <div><label className="block text-xs font-semibold mb-1.5">{stockModal.type === 'adjust' ? 'New Quantity' : 'Quantity'}</label><input type="number" min="0" value={stockQty} onChange={e => setStockQty(e.target.value)} className={inp} autoFocus /></div>
          <div><label className="block text-xs font-semibold mb-1.5">Reason</label><input value={stockReason} onChange={e => setStockReason(e.target.value)} className={inp} placeholder="Optional reason" /></div>
          <div className="flex justify-end gap-3">
            <button onClick={() => { setStockModal(null); setStockQty(''); setStockReason('') }} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold hover:bg-gv-bg">Cancel</button>
            <button onClick={handleStock} className={`px-6 py-2.5 rounded-lg text-white text-sm font-semibold ${stockModal.type === 'in' ? 'bg-emerald-600 hover:bg-emerald-700' : stockModal.type === 'out' ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700'}`}>Confirm</button>
          </div>
        </div>
        </>}
      </Modal>

      <ConfirmModal
        open={askRegister} onClose={() => setAskRegister(false)} onConfirm={loadRegister} variant="warning" confirmText={`Remove ${register?.old.length || 0} and load ${register?.total || 0}`}
        title="Load your register products?"
        message={register?.old.length ? `These will be removed from the shop: ${register.old.slice(0, 40).map(o => o.name).join(', ')}${register.old.length > 40 ? ` and ${register.old.length - 40} more` : ''}. Old bills stay safe.` : 'The shop has no products now, so nothing will be removed.'}
      />
      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        typeText="DELETE"
        title={`Delete product "${deleteTarget?.productName}${deleteTarget?.packagingSize ? ` (${deleteTarget.packagingSize})` : ''}"?`}
        message="This product will be hidden from your lists. Old bills will stay."
      />
    </div>
  )
}
