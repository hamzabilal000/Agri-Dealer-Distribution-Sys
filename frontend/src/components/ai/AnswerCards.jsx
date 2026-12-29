import { useState } from 'react'
import { HiOutlineEye, HiOutlineQuestionMarkCircle, HiOutlineCheckCircle, HiOutlineChevronDown, HiOutlineShieldExclamation, HiOutlineShoppingCart, HiOutlineUsers } from 'react-icons/hi'
import CountUp from '../CountUp.jsx'
import { words, unitName, money, textDir } from './labels.js'

const box = 'bg-white rounded-3xl border border-gv-border shadow-sm overflow-hidden'

function Shell({ lang, className = '', children }) {
  const dir = textDir(lang)
  return <div dir={dir.dir} lang={dir.lang} className={`${box} ${dir.className} ${className}`}>{children}</div>
}

const MOST_TANKS = 10

// One small tank for every spray tank, filled one after the other
function Tanks({ count }) {
  const shown = Math.min(Math.ceil(count), MOST_TANKS)
  return (
    <div aria-hidden="true" className="flex flex-wrap items-end gap-1.5">
      {Array.from({ length: shown }, (_, i) => <span key={i} className="tank"><i style={{ animationDelay: `${i * 90}ms`, height: `${Math.min(1, count - i) * 100}%` }} /></span>)}
      {count > MOST_TANKS && <span className="text-xs font-bold text-gv-muted">+{Math.ceil(count) - MOST_TANKS}</span>}
    </div>
  )
}

// ── Crop problem: what it is, which medicine, how much, what it costs ──
function TreatmentCard({ card, onBill, onWrong, busy }) {
  const [showOthers, setShowOthers] = useState(false)
  const t = words(card.lang)
  const [medicine, setMedicine] = useState(card.medicine)
  const others = [card.medicine, ...card.others].filter((m) => m && m.inventory_id !== medicine?.inventory_id)
  const dose = medicine?.dose
  const notes = medicine === card.medicine ? card.notes : []

  return (
    <Shell lang={card.lang}>
      <div className="treat-top px-4 sm:px-5 py-4 text-white">
        <p className="text-xs font-bold text-emerald-200">{card.crop}</p>
        <h3 className="text-xl font-black leading-snug"><span className="sr-only">{card.crop}: </span>{card.problem}</h3>
      </div>
      {card.brief && (
        <dl className="grid sm:grid-cols-3 gap-2 px-4 pt-4 rise-each">
          {[[HiOutlineEye, t.sign, card.brief.sign, 'bg-sky-50 text-sky-800'], [HiOutlineQuestionMarkCircle, t.cause, card.brief.cause, 'bg-violet-50 text-violet-800'], [HiOutlineCheckCircle, t.care, card.brief.care, 'bg-emerald-50 text-emerald-800']].filter(([, , text]) => text).map(([Icon, name, text, color]) => (
            <div key={name} className={`rounded-2xl px-3.5 py-3 ${color}`}>
              <dt className="flex items-center gap-1.5 text-xs font-black"><Icon className="w-4 h-4 shrink-0" />{name}</dt>
              <dd className="mt-1 text-sm text-gv-text leading-relaxed">{text}</dd>
            </div>
          ))}
        </dl>
      )}

      {medicine ? (
        <div className="m-4 rounded-2xl border-2 border-gv-accent/40 bg-gradient-to-b from-gv-accent/10 to-white p-4">
          <p className="text-xs font-semibold text-gv-muted">{t.medicine}</p>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-lg font-black text-gv-primary leading-snug"><bdi>{medicine.name}</bdi></p>
              <p className="text-xs text-gv-muted"><bdi>{medicine.active}</bdi></p>
            </div>
            <p className="shrink-0 rounded-xl bg-white border border-gv-border px-3 py-1.5 text-center text-sm font-black text-gv-text">
              {medicine.stock} {unitName(medicine.unit, card.lang, medicine.stock)}
              <span className="block text-xs font-medium text-gv-muted">{t.inStock}</span>
            </p>
          </div>

          <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[
              [t.land, `${card.area.value} ${unitName(card.area.unit, card.lang, card.area.value)}`],
              [t.take, dose?.packs != null ? `${dose.packs} ${unitName(medicine.unit, card.lang, dose.packs)}` : t.seeLabel],
              [t.price, dose?.cost != null ? money(dose.cost) : `${money(medicine.price)}`],
            ].map(([name, value]) => (
              <div key={name} className="rounded-xl bg-white border border-gv-border px-1.5 py-2.5">
                <dt className="text-xs text-gv-muted">{name}</dt>
                <dd key={value} className="animate-countUp text-sm sm:text-lg font-black text-gv-text leading-snug">{value}</dd>
              </div>
            ))}
          </dl>
          {dose?.tanks > 0 && (
            <div className="mt-3 rounded-xl bg-white border border-gv-border px-3 py-2.5">
              <Tanks key={`${medicine.inventory_id}${dose.tanks}`} count={dose.tanks} />
              <p className="mt-1.5 text-sm text-gv-text">
                <strong>{t.mix}:</strong> <bdi>{dose.total}</bdi> + <bdi>{dose.water_liters} L</bdi> {t.water} = {dose.tanks} {t.tanks}
              </p>
            </div>
          )}
          {medicine.dose_source === 'guide' && <p className="mt-1 text-xs text-gv-muted">{t.guide}</p>}
          {medicine.expiry && <p className="mt-1 text-xs font-semibold text-amber-800">{t.expires}: <bdi>{medicine.expiry}</bdi></p>}
          {notes.map((n) => <p key={n} className="mt-2 text-sm font-semibold text-amber-800">{n}</p>)}
          <button
            type="button" disabled={busy}
            onClick={() => onBill(medicine, Math.min(dose?.packs || 0, medicine.stock))}
            className="btn-glow mt-3 w-full inline-flex items-center justify-center gap-2 py-3 rounded-full bg-gv-primary text-white text-sm font-bold hover:bg-gv-primary-dark disabled:opacity-60"
          >
            <HiOutlineShoppingCart className="w-5 h-5" />
            {t.bill}{dose?.packs ? ` (${Math.min(dose.packs, medicine.stock)} ${unitName(medicine.unit, card.lang, dose.packs)})` : ''}
          </button>
        </div>
      ) : card.market.length > 0 && (
        <div className="m-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-bold text-amber-900">{t.noMedicine}</p>
          <ul className="mt-1 text-sm text-amber-900">
            {card.market.map((m) => <li key={m.name}><bdi className="font-bold">{m.name}</bdi> {m.active && <bdi className="text-xs">({m.active})</bdi>}</li>)}
          </ul>
        </div>
      )}

      <div className={`px-4 pb-4 space-y-2 text-sm leading-relaxed text-gv-text ${medicine || card.market.length ? '' : 'pt-4'}`}>
        <p><strong>{t.how}:</strong> {card.how}</p>
        <p className="flex items-start gap-2 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 px-3.5 py-2.5">
          <HiOutlineShieldExclamation className="w-5 h-5 shrink-0 mt-0.5" />
          <span><strong>{t.warning}:</strong> {card.warning}</span>
        </p>
      </div>

      {onWrong && (
        <button type="button" disabled={busy} onClick={onWrong} className="mx-4 mb-4 text-sm font-semibold text-red-700 underline underline-offset-4 disabled:opacity-60">{t.wrong}</button>
      )}

      {others.length > 0 && (
        <div className="border-t border-gv-border">
          <button type="button" onClick={() => setShowOthers(!showOthers)} aria-expanded={showOthers} className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-gv-primary hover:bg-gv-bg">
            {t.others} ({others.length})
            <HiOutlineChevronDown className={`w-4 h-4 transition-transform ${showOthers ? 'rotate-180' : ''}`} />
          </button>
          {showOthers && others.map((m) => (
            <button key={m.inventory_id} type="button" onClick={() => { setMedicine(m); setShowOthers(false) }} className="w-full flex items-center justify-between animate-fadeIn gap-3 px-4 py-2.5 border-t border-gv-border text-start text-sm hover:bg-gv-bg">
              <span className="min-w-0"><bdi className="font-bold text-gv-text">{m.name}</bdi><span className="block text-xs text-gv-muted"><bdi>{m.active}</bdi></span></span>
              <span className="shrink-0 font-bold text-gv-text">{m.dose?.cost != null ? money(m.dose.cost) : money(m.price)}</span>
            </button>
          ))}
        </div>
      )}
    </Shell>
  )
}

const dotStyle = { expired: 'bg-red-500', expiring: 'bg-orange-400', low: 'bg-amber-400', ok: 'bg-emerald-500' }
const statusStyle = { expired: 'bg-red-100 text-red-700', expiring: 'bg-orange-100 text-orange-800', low: 'bg-amber-100 text-amber-800' }

function StockCard({ card }) {
  const t = words(card.lang)
  return (
    <Shell lang={card.lang}>
      <ul className="divide-y divide-gv-border">
        {card.items.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span className="min-w-0 flex-1">
              <span aria-hidden="true" className={`inline-block align-middle me-2 w-2.5 h-2.5 rounded-full ${dotStyle[i.status] || dotStyle.ok}`} />
              <bdi className="font-bold text-gv-text">{i.name}</bdi> <bdi className="text-xs text-gv-muted">{i.pack}</bdi>
              {statusStyle[i.status] && <span className={`mx-1.5 px-2 py-0.5 rounded-full text-xs font-bold ${statusStyle[i.status]}`}>{t.status[i.status]}</span>}
              {(i.status === 'expired' || i.status === 'expiring') && <bdi className="text-xs text-gv-muted">{i.expiry}</bdi>}
            </span>
            <span className="shrink-0 text-end">
              <span className="font-black text-gv-text">{i.stock} {unitName(i.unit, card.lang, i.stock)}</span>
              <span className="block text-xs text-gv-muted">{money(i.price)}</span>
            </span>
          </li>
        ))}
      </ul>
      {card.count > card.items.length && <p className="px-4 py-2 text-xs text-gv-muted border-t border-gv-border">+{card.count - card.items.length} {t.more}</p>}
    </Shell>
  )
}

const FACES = ['bg-rose-100 text-rose-700', 'bg-amber-100 text-amber-800', 'bg-sky-100 text-sky-700', 'bg-violet-100 text-violet-700', 'bg-emerald-100 text-emerald-700']

function KhataCard({ card, fresh }) {
  const t = words(card.lang)
  const most = Math.max(1, ...card.rows.map((r) => r.owed))
  return (
    <Shell lang={card.lang}>
      {card.count > 1 && card.total > 0 && (
        <div className="flex items-center gap-3 px-4 py-4 bg-gradient-to-r from-rose-600 to-red-500 text-white">
          <span className="flex items-center justify-center w-11 h-11 shrink-0 rounded-2xl bg-white/20"><HiOutlineUsers className="w-6 h-6" /></span>
          <p className="min-w-0">
            <span className="block text-xs font-semibold text-white/85">{t.owes}</span>
            <bdi className="text-2xl font-black leading-tight">{fresh ? <CountUp value={card.total} show={money} /> : money(card.total)}</bdi>
          </p>
        </div>
      )}
      <ul className="divide-y divide-gv-border">
        {card.rows.map((r, i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-3 text-sm">
            <span aria-hidden="true" className={`flex items-center justify-center w-9 h-9 shrink-0 rounded-full font-black ${FACES[i % FACES.length]}`}>{[...(r.name || '?').trim()][0]?.toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <bdi className="min-w-0 font-bold text-gv-text break-words">{r.name}</bdi>
                <span className={`shrink-0 font-black ${r.owed > 0 ? 'text-red-600' : 'text-emerald-700'}`}>{r.owed > 0 ? <bdi>{money(r.owed)}</bdi> : t.nobody}</span>
              </span>
              {r.phone && <bdi className="block text-xs text-gv-muted">{r.phone}</bdi>}
              {card.rows.length > 1 && r.owed > 0 && <span aria-hidden="true" className="block mt-1.5 h-1.5 rounded-full bg-rose-100"><i className="grow-bar block h-full rounded-full bg-rose-500" style={{ width: `${Math.max(3, (r.owed / most) * 100)}%`, animationDelay: `${Math.min(i, 8) * 60}ms` }} /></span>}
            </span>
          </li>
        ))}
      </ul>
      {card.count > card.rows.length && <p className="px-4 py-2 text-xs text-gv-muted border-t border-gv-border">+{card.count - card.rows.length} {t.more}</p>}
    </Shell>
  )
}

// ── The day in one look: today's sale big, the rest as small boxes ──
function SummaryCard({ card }) {
  const [first, ...rest] = card.rows
  return (
    <Shell lang={card.lang}>
      <dl className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 rise-each">
        <div className="treat-top col-span-full rounded-2xl px-4 py-3.5 text-white">
          <dt className="text-xs font-bold text-emerald-200">{first.label}</dt>
          <dd className="text-3xl font-black leading-tight"><bdi>{first.value}</bdi></dd>
        </div>
        {rest.map((r) => (
          <div key={r.label} className="rounded-2xl bg-gv-bg px-3.5 py-3">
            <dt className="text-xs text-gv-muted leading-snug">{r.label}</dt>
            <dd className="mt-0.5 text-base font-black text-gv-text"><bdi>{r.value}</bdi></dd>
          </div>
        ))}
      </dl>
    </Shell>
  )
}

function Rows({ rows }) {
  return (
    <dl className="divide-y divide-gv-border">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
          <dt className="text-gv-muted">{r.label}</dt>
          <dd className="font-bold text-gv-text text-end"><bdi>{r.value}</bdi></dd>
        </div>
      ))}
    </dl>
  )
}

// ── What we understood. The yes / no buttons come below it, and no medicine is shown yet ──
function CheckCard({ card }) {
  return (
    <Shell lang={card.lang} className="ring-2 ring-amber-300">
      <div className="flex items-start gap-3 px-4 py-4 bg-gradient-to-br from-amber-50 to-white">
        <span className="ask-icon flex items-center justify-center w-11 h-11 shrink-0 rounded-2xl bg-amber-400 text-white"><HiOutlineQuestionMarkCircle className="w-7 h-7" /></span>
        <div>
          {card.word && <p className="text-xs text-gv-muted"><bdi>&quot;{card.word}&quot;</bdi> =</p>}
          <h3 className="text-lg font-black text-gv-text leading-snug">{card.crop}: {card.problem}</h3>
          <p className="mt-1 text-sm text-gv-text leading-relaxed"><strong>{words(card.lang).sign}:</strong> {card.sign}</p>
        </div>
      </div>
    </Shell>
  )
}

export function AnswerCard({ card, fresh, onBill, onWrong, busy }) {
  if (card.type === 'check') return <CheckCard card={card} />
  if (card.type === 'treatment') return <TreatmentCard card={card} onBill={onBill} onWrong={onWrong} busy={busy} />
  if (card.type === 'stock') return <StockCard card={card} />
  if (card.type === 'khata') return <KhataCard card={card} fresh={fresh} />
  if (card.type === 'summary') return card.rows.length ? <SummaryCard card={card} /> : null
  return null
}

// ── Nothing is saved until Confirm is pressed here ──
export function ConfirmCard({ action, onConfirm, onCancel }) {
  const t = words(action.lang)
  const status = action.status || 'pending'
  const problem = action.error || (action.unsure && status === 'pending' && t.noAnswer)
  return (
    <Shell lang={action.lang} className={status === 'pending' ? 'ring-2 ring-gv-accent/50' : status === 'saved' ? 'ring-2 ring-emerald-500' : ''}>
      <div className="flex items-center justify-between gap-2 px-4 py-3 bg-gv-bg/70 border-b border-gv-border">
        <h3 className="font-black text-gv-text">{action.title}</h3>
        {status === 'saved' && <span className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="saved-tick w-6 h-6"><circle cx="12" cy="12" r="11" fill="#16a34a" /><path d="m7 12.5 3.4 3.4L17 9.2" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>{t.saved}</span>}
      </div>
      {action.lines.length > 0 && (
        <ul className="divide-y divide-gv-border border-b border-gv-border">
          {action.lines.map((l) => (
            <li key={l.inventory} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <span><bdi className="font-bold text-gv-text">{l.name}</bdi><span className="block text-xs text-gv-muted">{l.quantity} {unitName(l.unit, action.lang, l.quantity)} × {money(l.price)}</span>
                {l.regular != null && <span className="block text-xs font-semibold text-amber-700">{t.onlyHere}{l.regular > 0 && <> ({t.normalPrice} <bdi>{money(l.regular)}</bdi>)</>}</span>}
              </span>
              <span className="shrink-0 whitespace-nowrap font-bold text-gv-text">{money(l.total)}</span>
            </li>
          ))}
        </ul>
      )}
      <Rows rows={action.rows} />
      {problem && <p role="alert" className="mx-4 my-2 rounded-lg bg-red-50 text-red-700 px-3 py-2 text-sm font-semibold">{problem}</p>}
      {(status === 'pending' || status === 'saving') && (
        <div className="flex gap-2 p-4 pt-3">
          <button type="button" disabled={status === 'saving'} onClick={onConfirm} className="btn-glow flex-1 py-3 rounded-full bg-gv-primary text-white text-sm font-bold hover:bg-gv-primary-dark disabled:opacity-60">{status === 'saving' ? t.saving : t.confirm}</button>
          {/* When no answer came, it may be saved already. "Cancelled. Nothing was saved." could then be untrue. */}
          {!action.unsure && <button type="button" disabled={status === 'saving'} onClick={onCancel} className="px-5 py-3 rounded-full border border-gv-border text-sm font-bold text-gv-text hover:bg-gv-bg">{t.cancel}</button>}
        </div>
      )}
      {status === 'saved' && action.result && <p className="px-4 pb-3 text-sm font-semibold text-emerald-700"><bdi>{action.result}</bdi></p>}
      {status === 'cancelled' && <p className="px-4 pb-3 pt-1 text-sm text-gv-muted">{t.cancelled}</p>}
      {status === 'replaced' && <p className="px-4 pb-3 pt-1 text-sm text-gv-muted">{t.replaced}</p>}
    </Shell>
  )
}
