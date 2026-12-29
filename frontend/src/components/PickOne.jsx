import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { HiOutlineChevronDown, HiOutlineSearch } from 'react-icons/hi'

const SHOWN = 40
const plain = (text) => String(text || '').toLowerCase()

/**
 * A list with a search box, for lists that are too long for <select> (the shop has more than 300 products).
 * options: [{ value, label, note, warn }]. The words can be typed in any order, also from the note.
 * empty: the text when nothing is chosen. clearLabel: adds a first line that chooses nothing.
 */
export default function PickOne({ options, value, onChange, empty = 'Select', clearLabel = '', label, className = '' }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const inputRef = useRef(null)
  const listRef = useRef(null)
  const listId = useId()
  const chosen = options.find((o) => o.value === value)

  const found = useMemo(() => {
    const words = plain(text).split(/\s+/).filter(Boolean)
    const hits = options.filter((o) => { const all = plain(`${o.label} ${o.note || ''}`); return words.every((w) => all.includes(w)) })
    return clearLabel && !words.length ? [{ value: '', label: clearLabel }, ...hits] : hits
  }, [options, text, clearLabel])
  const shown = found.slice(0, SHOWN)

  useEffect(() => { if (open) listRef.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }) }, [open, at])

  const show = () => { setText(''); setAt(0); setOpen(true) }
  const close = () => setOpen(false)
  const pick = (option) => { close(); inputRef.current?.blur(); onChange(option.value) }

  const onKeyDown = (e) => {
    if (e.key === 'Escape' && open) { e.stopPropagation(); return close() } // closes only this list, not the whole form
    if (e.key === 'Enter') { e.preventDefault(); return open ? shown[at] && pick(shown[at]) : show() }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    if (!open) return show()
    setAt((i) => Math.min(shown.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1))))
  }

  return (
    <div className="relative">
      {open && <HiOutlineSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gv-muted pointer-events-none" />}
      <input
        ref={inputRef} role="combobox" aria-expanded={open} aria-controls={listId} aria-label={label} autoComplete="off"
        value={open ? text : chosen?.label || ''} placeholder={open ? 'Type to search...' : empty} title={chosen?.label}
        onChange={(e) => { if (!open) setOpen(true); setText(e.target.value); setAt(0) }}
        onFocus={show} onClick={() => { if (!open) show() }} onBlur={close} onKeyDown={onKeyDown}
        className={`${className} cursor-pointer text-ellipsis !pr-8 ${open ? '!pl-9 !bg-white' : ''}`}
      />
      <HiOutlineChevronDown className={`absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gv-muted pointer-events-none transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      {open && (
        <ul ref={listRef} id={listId} role="listbox" onMouseDown={(e) => e.preventDefault()} className="pick-list absolute left-0 z-20 mt-1.5 w-full min-w-[min(20rem,100%)] sm:min-w-80 max-h-64 overflow-y-auto rounded-xl border border-gv-border bg-white p-1 shadow-xl">
          {shown.map((o, i) => (
            <li key={o.value || 'none'} role="option" aria-selected={i === at} onClick={() => pick(o)} onMouseMove={() => { if (i !== at) setAt(i) }}
              className={`cursor-pointer rounded-lg px-3 py-2 ${i === at ? 'bg-gv-accent/10' : ''}`}>
              <p className={`text-sm leading-tight ${o.value === value ? 'font-bold text-gv-accent' : 'font-semibold text-gv-text'}`}>{o.label}</p>
              {o.note && <p className={`text-xs mt-0.5 ${o.warn ? 'text-red-600 font-semibold' : 'text-gv-muted'}`}>{o.note}</p>}
            </li>
          ))}
          {!shown.length && <li className="px-3 py-3 text-sm text-gv-muted">Nothing found. Try another word.</li>}
          {found.length > SHOWN && <li className="px-3 py-2 text-xs text-gv-muted">{found.length - SHOWN} more. Type a name to find them.</li>}
        </ul>
      )}
    </div>
  )
}
