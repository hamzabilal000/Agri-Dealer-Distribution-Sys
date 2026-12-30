import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { HiOutlineX, HiOutlineSearch, HiOutlineDownload } from 'react-icons/hi'
import api, { ONE_MINUTE } from '../../services/api.js'
import Modal from '../Modal.jsx'

const FILTERS = [['', 'All'], ['wrong', 'Wrong'], ['guessed', 'Guessed'], ['noanswer', 'No answer'], ['error', 'Error']]
const NO_ANSWER = 'No internet or server is not answering'

const Tag = ({ color, children }) => <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${color}`}>{children}</span>

function Row({ chat: c }) {
  const facts = [[c.crop, c.problem].filter(Boolean).join(': '), c.medicine && `Medicine: ${c.medicine}`, c.photoSaid].filter(Boolean)
  const guess = c.result === 'guessed' && `Word not in our list: ${c.word}. ${c.guessRight === true ? 'You said: Haan' : c.guessRight === false ? 'You said: Nahi' : 'No Haan or Nahi yet'}`
  return (
    <li className="py-3 space-y-1 text-sm">
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-gv-muted">
        <span className="me-1">{new Date(c.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span>
        {c.photo && <Tag color="bg-gv-bg text-gv-text">Photo</Tag>}
        {c.wrong && <Tag color="bg-red-100 text-red-700">Wrong</Tag>}
        {c.error ? <Tag color="bg-red-100 text-red-700">Error</Tag> : !c.answered && <Tag color="bg-amber-100 text-amber-800">{c.result === 'refused' ? 'Refused' : 'No answer'}</Tag>}
        {c.result === 'guessed' && <Tag color="bg-amber-100 text-amber-800">Guessed</Tag>}
        {c.cards.filter((x) => x.confirmed).map((x) => <Tag key={x.id} color="bg-emerald-100 text-emerald-700"><bdi>{x.title}</bdi>: saved</Tag>)}
      </div>
      {c.question && <p dir="auto" className="font-bold text-gv-text whitespace-pre-wrap break-words">{c.question}</p>}
      <p dir="auto" className="text-gv-text whitespace-pre-wrap break-words">{c.reply || c.error}</p>
      {facts.map((f) => <p key={f} className="text-xs text-gv-muted break-words"><bdi>{f}</bdi></p>)}
      {guess && <p className="text-xs text-gv-muted break-words"><bdi>{guess}</bdi></p>}
      {c.askedBack && <p className="text-xs text-gv-muted break-words">Asked back: <bdi>{c.askedBack}</bdi></p>}
    </li>
  )
}

function Questions({ onClose }) {
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const [list, setList] = useState(null) // { chats, total, more }, or { failed: true }
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(typed.trim()); setPage(1) }, 400)
    return () => clearTimeout(timer)
  }, [typed])

  useEffect(() => {
    const controller = new AbortController() // a late answer to an older search is not shown
    api.get('/predict/chats', { params: { search, filter, page }, signal: controller.signal, ...ONE_MINUTE })
      .then(({ data }) => setList((old) => (page > 1 && old?.chats ? { ...data, chats: [...old.chats, ...data.chats.filter((c) => !old.chats.some((o) => o._id === c._id))] } : data)))
      .catch(() => { if (!controller.signal.aborted) setList({ failed: true }) })
    return () => controller.abort()
  }, [search, filter, page, attempt])

  const download = async () => {
    setSaving(true)
    try {
      const { data } = await api.get('/predict/chats/file', { params: { search, filter }, responseType: 'blob', ...ONE_MINUTE })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(data)
      link.download = `ai-questions-${new Date().toLocaleDateString('en-CA')}.csv`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10000)
    } catch { toast.error(NO_ANSWER) } finally { setSaving(false) }
  }

  return (
    <>
      <div className="flex items-center justify-between px-5 py-4 border-b border-gv-border">
        <h2 className="text-lg font-black text-gv-text">Questions{list?.total > 0 && ` (${list.total})`}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button>
      </div>
      <div className="px-5 pt-4 space-y-3">
        <div className="flex gap-2">
          <label className="relative flex-1 min-w-0">
            <HiOutlineSearch className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gv-muted" />
            <input value={typed} onChange={(e) => setTyped(e.target.value)} dir="auto" maxLength={100} placeholder="Search..." aria-label="Search the questions" className="w-full ps-9 pe-3 py-2.5 rounded-lg border border-gv-border bg-gv-bg/30 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30" />
          </label>
          <button type="button" onClick={download} disabled={saving || !list?.total} className="shrink-0 inline-flex items-center gap-1.5 px-3.5 rounded-lg border border-gv-border text-sm font-semibold text-gv-text hover:bg-gv-bg disabled:opacity-60"><HiOutlineDownload className="w-4 h-4" /> {saving ? 'Wait...' : 'CSV'}</button>
        </div>
        <div className="flex flex-wrap gap-2">
          {FILTERS.map(([value, name]) => (
            <button key={name} type="button" aria-pressed={filter === value} onClick={() => { setFilter(value); setPage(1) }} className={`px-3 py-1.5 rounded-full border text-sm font-semibold ${filter === value ? 'bg-gv-primary border-gv-primary text-white' : 'border-gv-border text-gv-text hover:bg-gv-bg'}`}>{name}</button>
          ))}
        </div>
      </div>
      <div className="px-5 pb-5 pt-2 max-h-[60vh] overflow-y-auto">
        {!list && <p role="status" className="py-4 text-sm text-gv-muted">Loading...</p>}
        {list?.failed && (
          <div role="alert" className="py-4 text-sm">
            <p className="font-semibold text-red-600">{NO_ANSWER}</p>
            <button type="button" onClick={() => { setList(null); setPage(1); setAttempt((n) => n + 1) }} className="mt-2 font-bold text-gv-primary underline underline-offset-4">Try again</button>
          </div>
        )}
        {list?.chats?.length === 0 && <p className="py-4 text-sm text-gv-muted">No questions here.</p>}
        <ul className="divide-y divide-gv-border">{list?.chats?.map((c) => <Row key={c._id} chat={c} />)}</ul>
        {list?.more && <button type="button" onClick={() => setPage(page + 1)} className="w-full py-2.5 rounded-lg border border-gv-border text-sm font-semibold text-gv-text hover:bg-gv-bg">Show more</button>}
      </div>
    </>
  )
}

export default function QuestionsModal({ open, onClose }) {
  return <Modal open={open} onClose={onClose} size="lg">{open && <Questions onClose={onClose} />}</Modal>
}
