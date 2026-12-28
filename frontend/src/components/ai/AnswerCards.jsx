import { useState } from 'react'
import { HiOutlineEye, HiOutlineQuestionMarkCircle, HiOutlineCheckCircle, HiOutlineChevronDown, HiOutlineShieldExclamation } from 'react-icons/hi'
import { words, unitName, money, textDir } from './labels.js'

const box = 'bg-white rounded-xl border border-gv-border shadow-sm overflow-hidden'

function Shell({ lang, className = '', children }) {
  const dir = textDir(lang)
  return <div dir={dir.dir} lang={dir.lang} className={`${box} ${dir.className} ${className}`}>{children}</div>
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
      <div className="px-4 pt-4 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-black text-gv-text">{card.crop}: {card.problem}</h3>
        </div>
        {card.brief && (
          <dl className="mt-3 divide-y divide-gv-border rounded-xl border border-gv-border">
            {[[HiOutlineEye, t.sign, card.brief.sign], [HiOutlineQuestionMarkCircle, t.cause, card.brief.cause], [HiOutlineCheckCircle, t.care, card.brief.care]].filter(([, , text]) => text).map(([Icon, name, text]) => (
              <div key={name} className="flex items-start gap-3 px-3 py-2.5">
                <Icon className="w-5 h-5 shrink-0 mt-0.5 text-gv-primary" />
                <div>
                  <dt className="text-xs font-bold text-gv-primary">{name}</dt>
                  <dd className="text-sm text-gv-text leading-relaxed">{text}</dd>
                </div>
              </div>
            ))}
          </dl>
        )}
      </div>

      {medicine ? (
        <div className="mx-4 mb-4 rounded-xl border border-gv-accent/40 bg-gv-bg/60 p-4">
          <p className="text-xs font-semibold text-gv-muted">{t.medicine}</p>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-lg font-black text-gv-primary leading-snug"><bdi>{medicine.name}</bdi></p>
              <p className="text-xs text-gv-muted"><bdi>{medicine.active}</bdi></p>
            </div>
            <p className="shrink-0 text-end text-sm font-bold text-gv-text">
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
              <div key={name} className="rounded-lg bg-white border border-gv-border px-1.5 py-2">
                <dt className="text-xs text-gv-muted">{name}</dt>
                <dd className="text-sm sm:text-base font-black text-gv-text leading-snug">{value}</dd>
              </div>
            ))}
          </dl>
          {dose?.tanks > 0 && (
            <p className="mt-3 text-sm text-gv-text">
              <strong>{t.mix}:</strong> <bdi>{dose.total}</bdi> + <bdi>{dose.water_liters} L</bdi> {t.water} = {dose.tanks} {t.tanks}
            </p>
          )}
          {medicine.dose_source === 'guide' && <p className="mt-1 text-xs text-gv-muted">{t.guide}</p>}
          {medicine.expiry && <p className="mt-1 text-xs font-semibold text-amber-800">{t.expires}: <bdi>{medicine.expiry}</bdi></p>}
          {notes.map((n) => <p key={n} className="mt-2 text-sm font-semibold text-amber-800">{n}</p>)}
          <button
            type="button" disabled={busy}
            onClick={() => onBill(medicine, Math.min(dose?.packs || 0, medicine.stock))}
            className="mt-3 w-full py-2.5 rounded-xl bg-gv-primary text-white text-sm font-bold hover:bg-gv-primary-dark transition disabled:opacity-60"
          >
            {t.bill}{dose?.packs ? ` (${Math.min(dose.packs, medicine.stock)} ${unitName(medicine.unit, card.lang, dose.packs)})` : ''}
          </button>
        </div>
      ) : card.market.length > 0 && (
        <div className="mx-4 mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-bold text-amber-900">{t.noMedicine}</p>
          <ul className="mt-1 text-sm text-amber-900">
            {card.market.map((m) => <li key={m.name}><bdi className="font-bold">{m.name}</bdi> {m.active && <bdi className="text-xs">({m.active})</bdi>}</li>)}
          </ul>
        </div>
      )}

      <div className="px-4 pb-4 space-y-2 text-sm leading-relaxed text-gv-text">
        <p><strong>{t.how}:</strong> {card.how}</p>
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 text-amber-900 px-3 py-2">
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
            <button key={m.inventory_id} type="button" onClick={() => { setMedicine(m); setShowOthers(false) }} className="w-full flex items-center justify-between gap-3 px-4 py-2.5 border-t border-gv-border text-start text-sm hover:bg-gv-bg">
              <span className="min-w-0"><bdi className="font-bold text-gv-text">{m.name}</bdi><span className="block text-xs text-gv-muted"><bdi>{m.active}</bdi></span></span>
              <span className="shrink-0 font-bold text-gv-text">{m.dose?.cost != null ? money(m.dose.cost) : money(m.price)}</span>
            </button>
          ))}
        </div>
      )}
    </Shell>
  )
}

const statusStyle = { expired: 'bg-red-100 text-red-700', expiring: 'bg-orange-100 text-orange-800', low: 'bg-amber-100 text-amber-800' }

function StockCard({ card }) {
  const t = words(card.lang)
  return (
    <Shell lang={card.lang}>
      <ul className="divide-y divide-gv-border">
        {card.items.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span className="min-w-0">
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

function KhataCard({ card }) {
  const t = words(card.lang)
  return (
    <Shell lang={card.lang}>
      <ul className="divide-y divide-gv-border">
        {card.rows.map((r, i) => (
          <li key={i} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span className="min-w-0"><bdi className="font-bold text-gv-text">{r.name}</bdi>{r.phone && <bdi className="block text-xs text-gv-muted">{r.phone}</bdi>}</span>
            <span className={`shrink-0 font-black ${r.owed > 0 ? 'text-red-600' : 'text-emerald-700'}`}>{r.owed > 0 ? money(r.owed) : t.nobody}</span>
          </li>
        ))}
      </ul>
      {card.count > card.rows.length && <p className="px-4 py-2 text-xs text-gv-muted border-t border-gv-border">+{card.count - card.rows.length} {t.more}</p>}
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
      <div className="flex items-start gap-3 px-4 py-4">
        <HiOutlineQuestionMarkCircle className="w-7 h-7 shrink-0 text-amber-600" />
        <div>
          {card.word && <p className="text-xs text-gv-muted"><bdi>&quot;{card.word}&quot;</bdi> =</p>}
          <h3 className="text-lg font-black text-gv-text leading-snug">{card.crop}: {card.problem}</h3>
          <p className="mt-1 text-sm text-gv-text leading-relaxed"><strong>{words(card.lang).sign}:</strong> {card.sign}</p>
        </div>
      </div>
    </Shell>
  )
}

export function AnswerCard({ card, onBill, onWrong, busy }) {
  if (card.type === 'check') return <CheckCard card={card} />
  if (card.type === 'treatment') return <TreatmentCard card={card} onBill={onBill} onWrong={onWrong} busy={busy} />
  if (card.type === 'stock') return <StockCard card={card} />
  if (card.type === 'khata') return <KhataCard card={card} />
  if (card.type === 'summary') return <Shell lang={card.lang}><Rows rows={card.rows} /></Shell>
  return null
}

// ── Nothing is saved until Confirm is pressed here ──
export function ConfirmCard({ action, onConfirm, onCancel }) {
  const t = words(action.lang)
  const status = action.status || 'pending'
  const problem = action.error || (action.unsure && status === 'pending' && t.noAnswer)
  return (
    <Shell lang={action.lang} className={status === 'pending' ? 'ring-2 ring-gv-accent/40' : ''}>
      <div className="flex items-center justify-between gap-2 px-4 py-3 bg-gv-bg/70 border-b border-gv-border">
        <h3 className="font-black text-gv-text">{action.title}</h3>
        {status === 'saved' && <span className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700"><HiOutlineCheckCircle className="w-5 h-5" />{t.saved}</span>}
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
          <button type="button" disabled={status === 'saving'} onClick={onConfirm} className="flex-1 py-3 rounded-xl bg-gv-primary text-white text-sm font-bold hover:bg-gv-primary-dark transition disabled:opacity-60">{status === 'saving' ? t.saving : t.confirm}</button>
          {/* When no answer came, it may be saved already. "Cancelled. Nothing was saved." could then be untrue. */}
          {!action.unsure && <button type="button" disabled={status === 'saving'} onClick={onCancel} className="px-5 py-3 rounded-xl border border-gv-border text-sm font-bold text-gv-text hover:bg-gv-bg transition">{t.cancel}</button>}
        </div>
      )}
      {status === 'saved' && action.result && <p className="px-4 pb-3 text-sm font-semibold text-emerald-700"><bdi>{action.result}</bdi></p>}
      {status === 'cancelled' && <p className="px-4 pb-3 pt-1 text-sm text-gv-muted">{t.cancelled}</p>}
      {status === 'replaced' && <p className="px-4 pb-3 pt-1 text-sm text-gv-muted">{t.replaced}</p>}
    </Shell>
  )
}
