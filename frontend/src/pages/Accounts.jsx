import { useState, useEffect } from 'react'
import api, { ONE_MINUTE } from '../services/api.js'
import { showDate } from '../utils/date.js'
import ListLoading from '../components/ListLoading.jsx'
import toast from 'react-hot-toast'
import Modal from '../components/Modal.jsx'
import { useFormId, savedText, notSavedText } from '../utils/useFormId.js'
import { HiOutlineBookOpen, HiOutlineCash, HiOutlineUsers, HiOutlineOfficeBuilding } from 'react-icons/hi'

const fmt = (n) => `₨${(Number(n)||0).toLocaleString()}`
const inp = "w-full px-3.5 py-2.5 rounded-lg border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30"

export default function Accounts() {
  const [tab, setTab] = useState('receivables')
  const [customers, setCustomers] = useState([])
  const [companies, setCompanies] = useState([])
  const [receivables, setReceivables] = useState({ customers: [], totalReceivable: 0 })
  const [payables, setPayables] = useState({ summary: [], totalPayable: 0 })
  const [cashBook, setCashBook] = useState([])
  const [ledger, setLedger] = useState(null)
  const [ledgerType, setLedgerType] = useState('')
  const [cbDate, setCbDate] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }))
  const [loading, setLoading] = useState(false)
  const [payModal, setPayModal] = useState(null)
  const [payAmt, setPayAmt] = useState('')
  const [payMode, setPayMode] = useState('cash')
  const paymentId = useFormId()

  useEffect(() => {
    api.get('/customers/names').then(r => setCustomers(r.data.customers)).catch(() => {})
    api.get('/companies/names').then(r => setCompanies(r.data.companies)).catch(() => {})
  }, [])

  useEffect(() => {
    setLoading(true)
    // Scroll main content area to top on tab switch
    document.getElementById('main-content')?.scrollTo(0, 0)
    if (tab === 'receivables') api.get('/accounts/receivables').then(r => setReceivables(r.data)).catch(() => {}).finally(() => setLoading(false))
    else if (tab === 'payables') api.get('/accounts/payables-summary').then(r => setPayables(r.data)).catch(() => {}).finally(() => setLoading(false))
    else if (tab === 'cashbook') api.get('/accounts/cashbook', { params: { date: cbDate } }).then(r => setCashBook(r.data.books || [])).catch(() => {}).finally(() => setLoading(false))
    else setLoading(false)
  }, [tab, cbDate])

  const openCustomerLedger = async (id) => {
    setLedgerType('customer')
    try { const { data } = await api.get(`/accounts/customer-ledger/${id}`); setLedger(data) } catch { toast.error('Could not open this ledger') }
  }
  const openCompanyLedger = async (id) => {
    setLedgerType('company')
    try { const { data } = await api.get(`/accounts/company-ledger/${id}`); setLedger(data) } catch { toast.error('Could not open this ledger') }
  }

  const handleCollect = async () => {
    if (!payAmt || Number(payAmt) <= 0) return toast.error('Enter amount')
    try {
      const { data } = await api.post('/accounts/collect-payment', { requestId: paymentId.get(), customerId: payModal._id, amount: Number(payAmt), mode: payMode }, ONE_MINUTE)
      toast.success(savedText(data, 'Payment collected!')); paymentId.renew(); setPayModal(null); setPayAmt('')
      api.get('/accounts/receivables').then(r => setReceivables(r.data))
    } catch (err) { toast.error(notSavedText(err)) }
  }

  const tabs = [
    { id: 'receivables', label: 'Money to Receive', icon: HiOutlineUsers, color: 'text-red-600' },
    { id: 'payables', label: 'Bills to Pay', icon: HiOutlineOfficeBuilding, color: 'text-orange-600' },
    { id: 'cashbook', label: 'Cash Register', icon: HiOutlineCash, color: 'text-emerald-600' },
    { id: 'customer-ledger', label: 'Customer Records', icon: HiOutlineUsers, color: 'text-blue-600' },
    { id: 'company-ledger', label: 'Company Records', icon: HiOutlineOfficeBuilding, color: 'text-purple-600' },
  ]

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div><h1 className="text-2xl font-black text-gv-text flex items-center gap-3"><span style={{ fontSize: '28px' }}>💰</span> Money In / Out</h1><p className="text-sm text-gv-muted">Track all your money — who owes you and who you owe</p></div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">{tabs.map(t => <button key={t.id} onClick={() => { setTab(t.id); setLedger(null); document.getElementById('main-content')?.scrollTo(0, 0) }} className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${tab === t.id ? 'bg-gv-primary text-white shadow-lg shadow-gv-primary/20' : 'bg-white border border-gv-border text-gv-text hover:bg-gv-bg'}`}><t.icon className="w-4 h-4" />{t.label}</button>)}</div>

      {loading && <ListLoading />}

      {/* ── RECEIVABLES ── */}
      {!loading && tab === 'receivables' && <div className="space-y-4">
        <div style={{
          padding: '20px 24px', borderRadius: '16px',
          background: 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)',
          color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div>
            <p style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', opacity: 0.8, marginBottom: '4px' }}>Total Money to Receive</p>
            <p style={{ fontSize: '28px', fontWeight: '900', lineHeight: 1.1 }}>{fmt(receivables.totalReceivable)}</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span style={{
              padding: '6px 14px', borderRadius: '10px', background: 'rgba(255,255,255,0.2)',
              fontSize: '13px', fontWeight: '700', display: 'inline-block', textAlign: 'center',
            }}>
              {receivables.customers?.length === 1 ? '1 customer owes you' : `${receivables.customers?.length || 0} customers owe you`}
            </span>
          </div>
        </div>
        {receivables.customers?.length === 0 ? (
          <div style={{ background: 'white', borderRadius: '16px', border: '1px solid #dde9d7', padding: '40px', textAlign: 'center' }}>
            <span style={{ fontSize: '40px', display: 'block', marginBottom: '8px' }}>✅</span>
            <p style={{ color: '#6a8178' }}>No one owes you money right now!</p>
          </div>
        ) : (
        <div className="bg-white rounded-xl border border-gv-border overflow-hidden"><table className="w-full text-sm"><thead className="bg-gv-bg/50"><tr>{['Customer','Phone','Amount Owed','Actions'].map(h => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gv-muted uppercase">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gv-border">{receivables.customers?.map(c => <tr key={c._id} className="hover:bg-gv-bg/30">
            <td className="px-4 py-3 font-bold text-gv-text"><div className="flex items-center gap-2">{c.name}{c.isWalkin && <span style={{ fontSize: '9px', fontWeight: '700', padding: '1px 6px', borderRadius: '4px', background: '#fef3c7', color: '#b45309' }}>WALK-IN</span>}</div></td><td className="px-4 py-3 text-gv-muted">{c.phone || '—'}</td>
            <td className="px-4 py-3"><span style={{ fontWeight: '800', color: '#dc2626', background: '#fef2f2', padding: '3px 10px', borderRadius: '8px', fontSize: '13px' }}>{fmt(c.outstandingBalance)}</span></td>
            <td className="px-4 py-3"><div className="flex gap-1">{!c.isWalkin && <><button onClick={() => openCustomerLedger(c._id)} className="px-3 py-1 rounded-lg bg-blue-50 text-blue-600 text-xs font-semibold hover:bg-blue-100">📒 Ledger</button><button onClick={() => { paymentId.renew(); setPayModal(c); setPayAmt('') }} className="px-3 py-1 rounded-lg bg-emerald-50 text-emerald-600 text-xs font-semibold hover:bg-emerald-100">💰 Collect</button></>}{c.isWalkin && <span className="text-xs text-gv-muted italic">Credit sale — no linked customer</span>}</div></td>
          </tr>)}</tbody></table></div>
        )}
      </div>}

      {/* ── PAYABLES ── */}
      {!loading && tab === 'payables' && <div className="space-y-4">
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 flex items-center justify-between"><div><p className="text-xs font-bold text-orange-600 uppercase">Total Payable</p><p className="text-2xl font-black text-orange-700">{fmt(payables.totalPayable)}</p></div><span className="text-xs text-orange-500 font-semibold">{payables.summary?.length || 0} companies</span></div>
        <div className="bg-white rounded-xl border border-gv-border overflow-hidden"><table className="w-full text-sm"><thead className="bg-gv-bg/50"><tr>{['Company','Total Owed','Paid','Outstanding','Actions'].map(h => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gv-muted uppercase">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gv-border">{payables.summary?.map(c => <tr key={c._id} className="hover:bg-gv-bg/30">
            <td className="px-4 py-3 font-bold">{c.companyName}</td><td className="px-4 py-3">{fmt(c.totalOwed)}</td><td className="px-4 py-3 text-emerald-600">{fmt(c.totalPaid)}</td><td className="px-4 py-3 font-bold text-red-600">{fmt(c.outstanding)}</td>
            <td className="px-4 py-3"><button onClick={() => openCompanyLedger(c._id)} className="px-3 py-1 rounded-lg bg-blue-50 text-blue-600 text-xs font-semibold hover:bg-blue-100">Ledger</button></td>
          </tr>)}</tbody></table></div>
      </div>}

      {/* ── CASH BOOK ── */}
      {!loading && tab === 'cashbook' && <div className="space-y-4">
        <div className="flex items-center gap-3"><label className="text-xs font-semibold">Date:</label><input type="date" value={cbDate} onChange={e => setCbDate(e.target.value)} className="px-4 py-2 rounded-xl border border-gv-border text-sm" /></div>
        {cashBook.length === 0 ? <div className="bg-white rounded-xl border border-gv-border p-8 text-center text-gv-muted">No entries for this date.</div>
        : cashBook.map((b, i) => <div key={i} className="bg-white rounded-xl border border-gv-border overflow-hidden">
          <div className="grid grid-cols-4 gap-4 p-4 bg-gv-bg/30 border-b border-gv-border">
            <div><p className="text-[10px] font-bold text-gv-muted uppercase">Opening</p><p className="text-lg font-black">{fmt(b.openingBalance)}</p></div>
            <div><p className="text-[10px] font-bold text-emerald-600 uppercase">Cash In</p><p className="text-lg font-black text-emerald-600">{fmt(b.cashIn)}</p></div>
            <div><p className="text-[10px] font-bold text-red-600 uppercase">Cash Out</p><p className="text-lg font-black text-red-600">{fmt(b.cashOut)}</p></div>
            <div><p className="text-[10px] font-bold text-gv-primary uppercase">Closing</p><p className="text-lg font-black text-gv-primary">{fmt(b.closingBalance)}</p></div>
          </div>
          <table className="w-full text-sm"><thead><tr className="bg-gv-bg/20">{['Time','Type','Description','Amount','Direction'].map(h => <th key={h} className="text-left px-4 py-2 text-xs font-semibold text-gv-muted">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-gv-border">{b.entries?.map((e, j) => <tr key={j} className="hover:bg-gv-bg/20"><td className="px-4 py-2 text-xs">{e.time ? new Date(e.time).toLocaleTimeString() : '—'}</td><td className="px-4 py-2"><span className="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-100">{e.type}</span></td><td className="px-4 py-2">{e.description}</td><td className="px-4 py-2 font-bold">{fmt(e.amount)}</td><td className="px-4 py-2"><span className={`text-xs font-bold ${e.direction === 'in' ? 'text-emerald-600' : 'text-red-600'}`}>{e.direction?.toUpperCase()}</span></td></tr>)}</tbody>
          </table>
        </div>)}
      </div>}

      {/* ── CUSTOMER LEDGER ── */}
      {!loading && tab === 'customer-ledger' && !ledger && <div className="bg-white rounded-xl border border-gv-border p-6">
        <p className="text-sm font-semibold mb-3">Select a customer:</p>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">{customers.map(c => <button key={c._id} onClick={() => openCustomerLedger(c._id)} className="p-3 rounded-xl border border-gv-border hover:border-gv-accent hover:bg-gv-accent/5 transition-all text-left"><p className="font-bold text-sm">{c.name}</p><p className="text-xs text-gv-muted">{c.phone || 'No phone'}</p></button>)}</div>
      </div>}

      {/* ── COMPANY LEDGER ── */}
      {!loading && tab === 'company-ledger' && !ledger && <div className="bg-white rounded-xl border border-gv-border p-6">
        <p className="text-sm font-semibold mb-3">Select a company:</p>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">{companies.map(c => <button key={c._id} onClick={() => openCompanyLedger(c._id)} className="p-3 rounded-xl border border-gv-border hover:border-gv-accent hover:bg-gv-accent/5 transition-all text-left"><p className="font-bold text-sm">{c.name}</p></button>)}</div>
      </div>}

      {/* ── LEDGER VIEW ── */}
      {ledger && <div className="bg-white rounded-xl border border-gv-border overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-gv-bg/30 border-b border-gv-border">
          <div><h3 className="font-bold text-gv-text">{ledger.customer?.name || ledger.company?.name} — Ledger</h3><p className="text-xs text-gv-muted">Outstanding: <span className="font-bold text-red-600">{fmt(ledger.outstandingBalance || ledger.outstandingPayable)}</span></p></div>
          <button onClick={() => setLedger(null)} className="px-3 py-1.5 rounded-lg border border-gv-border text-xs font-semibold hover:bg-gv-bg">Back</button>
        </div>
        <table className="w-full text-sm"><thead><tr className="bg-gv-bg/20">{['Date','Type','Description','Debit','Credit','Balance'].map(h => <th key={h} className="text-left px-4 py-2 text-xs font-semibold text-gv-muted uppercase">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gv-border">{ledger.entries?.map((e, i) => <tr key={i} className="hover:bg-gv-bg/20">
            <td className="px-4 py-2 text-xs">{showDate(e.date)}</td>
            <td className="px-4 py-2"><span className={`px-2 py-0.5 rounded text-[10px] font-bold ${e.type === 'sale' || e.type === 'purchase' ? 'bg-blue-100 text-blue-700' : e.type === 'payment' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{e.type}</span></td>
            <td className="px-4 py-2">{e.description}</td>
            <td className="px-4 py-2 text-red-600 font-semibold">{e.debit > 0 ? fmt(e.debit) : '—'}</td>
            <td className="px-4 py-2 text-emerald-600 font-semibold">{e.credit > 0 ? fmt(e.credit) : '—'}</td>
            <td className="px-4 py-2 font-bold">{fmt(e.runningBalance)}</td>
          </tr>)}</tbody></table>
      </div>}

      <Modal open={!!payModal} onClose={() => setPayModal(null)} size="sm">
        {payModal && <>
        <div className="px-6 py-4 border-b border-gv-border"><h2 className="text-lg font-bold">Collect Payment</h2><p className="text-sm text-gv-muted">{payModal.name} · Owes: <span className="font-bold text-red-600">{fmt(payModal.outstandingBalance)}</span></p></div>
        <div className="p-6 space-y-4">
          <div><label className="block text-xs font-semibold mb-1.5">Amount ₨</label><input type="number" min="0" value={payAmt} onChange={e => setPayAmt(e.target.value)} className={inp} autoFocus /></div>
          <div><label className="block text-xs font-semibold mb-1.5">Mode</label><select value={payMode} onChange={e => setPayMode(e.target.value)} className={inp}><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option></select></div>
          <div className="flex justify-end gap-3"><button onClick={() => setPayModal(null)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold">Cancel</button><button onClick={handleCollect} className="px-6 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700">Collect</button></div>
        </div>
        </>}
      </Modal>
    </div>
  )
}
