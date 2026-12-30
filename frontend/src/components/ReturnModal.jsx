import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { HiOutlineX } from 'react-icons/hi'
import api, { ONE_MINUTE } from '../services/api.js'
import { newId, savedText, notSavedText } from '../utils/useFormId.js'
import { showDate } from '../utils/date.js'
import { rs, canReturn } from '../utils/returns.js'
import Modal from './Modal.jsx'

const inp = 'w-full px-3 py-2.5 rounded-lg border border-gv-border bg-gv-bg/30 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30'
const NO_ANSWER = 'No internet or server is not answering.'

// The numbers of the server in simple words. Nothing is counted here.
function Effect({ kind, name, effect: e }) {
  const sale = kind === 'sale'
  const back = [e.cash > 0 && `${rs(e.cash)} cash`, e.bank > 0 && `${rs(e.bank)} by bank`].filter(Boolean).join(' and ')
  const rows = [
    ['Value of the return', rs(e.value)],
    ['Udhaar', e.owesLess > 0 ? `${sale ? `${name} will owe` : `You will owe ${name}`} ${rs(e.owesLess)} less. Still to pay on this bill: ${rs(e.owedAfter)}.` : 'No change.'],
    ['Money', back ? `${sale ? 'Give' : 'Take'} back ${back} ${sale ? 'to' : 'from'} ${name}.` : 'No money to give or take back.'],
    ['Stock', e.stock.map((s) => `${s.name}: ${s.quantity} ${s.unit} ${sale ? 'come back' : 'go out'}. Stock ${s.from} → ${s.to}.`).join('\n')],
  ]
  return (
    <dl className="space-y-2 text-sm">
      {rows.map(([title, text]) => (
        <div key={title}><dt className="text-xs font-semibold text-gv-muted">{title}</dt><dd className="font-bold text-gv-text whitespace-pre-line break-words">{text}</dd></div>
      ))}
    </dl>
  )
}

/**
 * The box for a return of a bill (kind="sale") or a purchase (kind="purchase").
 * onSaved gets the bill as the server saved it.
 */
function ReturnBox({ kind, id, onClose, onSaved }) {
  const url = `/${kind}s/${id}`
  const [bill, setBill] = useState(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [taken, setTaken] = useState({}) // line of the bill: quantity
  const [reason, setReason] = useState('')
  const [preview, setPreview] = useState({}) // { key, effect } or { key, error }
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [requestId] = useState(newId) // the box is new each time it opens

  // Always the newest bill: somebody else may have returned something since the list was loaded
  useEffect(() => {
    const controller = new AbortController()
    api.get(url, { signal: controller.signal, ...ONE_MINUTE })
      .then(({ data }) => setBill(data[kind]))
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [url, kind, attempt])

  const items = Object.entries(taken).filter(([, q]) => Number(q) !== 0).map(([line, quantity]) => ({ line, quantity: Number(quantity) }))
  const key = items.length ? JSON.stringify([items, attempt]) : ''
  const now = key && preview.key === key ? preview : {}

  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      api.post(`${url}/return/preview`, { items: JSON.parse(key)[0] }, { signal: controller.signal, ...ONE_MINUTE })
        .then(({ data }) => setPreview({ key, effect: data.effect }))
        .catch((err) => { if (!controller.signal.aborted) setPreview({ key, error: err.response?.data?.message || NO_ANSWER }) })
    }, 350)
    return () => { clearTimeout(timer); controller.abort() }
  }, [key, url])

  const again = () => { setFailed(false); setError(''); setAttempt((n) => n + 1) }
  const close = () => { if (!saving) onClose() }

  const save = async (e) => {
    e.preventDefault()
    if (saving || !now.effect) return
    setSaving(true)
    setError('')
    try {
      const { data } = await api.post(`${url}/return`, { requestId, items, reason: reason.trim(), shown: now.effect }, ONE_MINUTE)
      toast.success(savedText(data, data.message, data[kind].returns.at(-1)?.returnNumber))
      onSaved(data[kind])
    } catch (err) {
      setSaving(false)
      setError(notSavedText(err))
      if (err.response?.status < 500) setAttempt((n) => n + 1) // the bill was changed: load it and the numbers again
    }
  }

  const name = bill && (kind === 'sale' ? bill.customerName : bill.companyName)
  return (
    <Modal open onClose={close} size="md">
      <div className="flex items-center justify-between px-6 py-4 border-b border-gv-border">
        <h2 className="text-lg font-bold">Return{bill && ` — ${bill.invoiceNumber || bill.purchaseNumber}`}</h2>
        <button type="button" onClick={close} aria-label="Close" className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button>
      </div>
      {!bill ? (
        <div className="p-6 text-sm">
          {failed ? <p role="alert" className="font-semibold text-red-600">{NO_ANSWER} <button type="button" onClick={again} className="font-bold text-gv-primary underline underline-offset-4">Try again</button></p> : <p role="status" className="text-gv-muted">Loading...</p>}
        </div>
      ) : (
        <form onSubmit={save} className="p-6 space-y-4">
          <p className="text-sm text-gv-muted break-words">{kind === 'sale' ? 'Customer' : 'Company'}: <span className="font-bold text-gv-text">{name}</span></p>
          <ul className="space-y-2">
            {bill.items.map((it) => {
              const most = canReturn(it)
              return (
                <li key={it._id} className="flex items-center gap-3 bg-gv-bg/30 rounded-lg p-3 border border-gv-border">
                  <div className="flex-1 min-w-0 text-sm">
                    <p className="font-bold text-gv-text break-words">{it.productName} <span className="font-semibold text-gv-muted">{rs(kind === 'sale' ? it.salePricePerUnit - it.discountPerUnit : it.purchasePrice)}</span></p>
                    <p className="text-xs text-gv-muted">Bought: {it.quantity} {it.unit} · Already returned: {it.returnedQuantity || 0}</p>
                    <p className="text-xs font-semibold text-gv-text">Can come back: {most}</p>
                  </div>
                  <input type="number" inputMode="decimal" min="0" max={most} step="any" placeholder="0" aria-label={`How many ${it.productName} to return`} disabled={!most || saving}
                    value={taken[it._id] ?? ''} onChange={(e) => setTaken({ ...taken, [it._id]: e.target.value })} className={`${inp} !w-24 text-right disabled:opacity-50`} />
                </li>
              )
            })}
          </ul>
          <label className="block text-xs font-semibold">Reason (optional)
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} dir="auto" disabled={saving} className={`${inp} mt-1.5 font-normal`} />
          </label>
          <div aria-live="polite" className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-4">
            {now.effect ? <Effect kind={kind} name={name} effect={now.effect} />
              : now.error ? <p className="text-sm font-semibold text-red-600">{now.error} {now.error === NO_ANSWER && <button type="button" onClick={again} className="font-bold text-gv-primary underline underline-offset-4">Try again</button>}</p>
                : <p className="text-sm text-gv-muted">{key ? 'Please wait...' : 'Write how many come back. Then you will see here what will happen.'}</p>}
          </div>
          {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={close} disabled={saving} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold hover:bg-gv-bg disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving || !now.effect} className="px-6 py-2.5 rounded-lg bg-gv-primary text-white text-sm font-semibold hover:bg-gv-primary-dark disabled:opacity-50">{saving ? 'Saving...' : 'Save Return'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}

export default function ReturnModal({ bill, ...props }) {
  return bill ? <ReturnBox key={bill._id} id={bill._id} {...props} /> : null
}

// The old returns inside a bill, also on paper
export function OldReturns({ bill }) {
  if (!bill.returns?.length) return null
  return (
    <div className="border border-gv-border rounded-lg p-3 space-y-2 text-sm">
      <p className="font-bold text-gv-text">Returns</p>
      {bill.returns.map((r) => (
        <div key={r.returnNumber} className="break-inside-avoid">
          <p className="flex justify-between gap-3 font-semibold"><span>{r.returnNumber} · {showDate(r.returnedAt)}</span><span>{rs(r.totalReturnAmount)}</span></p>
          {r.items.map((i, n) => <p key={n} className="flex justify-between gap-3 text-xs text-gv-muted"><span>{i.productName}: {i.quantity}</span><span>{rs(i.lineTotal ?? i.totalPrice)}</span></p>)}
          {r.reason && <p dir="auto" className="text-xs text-gv-muted break-words">Reason: {r.reason}</p>}
        </div>
      ))}
    </div>
  )
}
