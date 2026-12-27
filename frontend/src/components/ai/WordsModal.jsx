import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { HiOutlineX } from 'react-icons/hi'
import api from '../../services/api.js'
import Modal from '../Modal.jsx'

const btn = 'px-3.5 py-2 rounded-lg text-sm font-bold transition disabled:opacity-60'

function Words({ onClose }) {
  const [notes, setNotes] = useState(null)
  const [saving, setSaving] = useState('')

  const load = () => api.get('/predict/notes').then(({ data }) => setNotes(data)).catch(() => { toast.error('Could not load the words'); onClose() })
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const setStatus = async (id, status) => {
    setSaving(id)
    try { const { data } = await api.put(`/predict/notes/${id}`, { status }); toast.success(data.message); await load() }
    catch (err) { toast.error(err.response?.data?.message || 'Could not save') } finally { setSaving('') }
  }

  const words = notes?.fresh.filter((n) => n.kind === 'word') || []
  const wrong = notes?.fresh.filter((n) => n.kind === 'wrong') || []

  return (
    <>
      <div className="flex items-center justify-between px-5 py-4 border-b border-gv-border">
        <h2 className="text-lg font-black text-gv-text">Teach AI Help</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button>
      </div>
      <div className="p-5 space-y-6 max-h-[70vh] overflow-y-auto">
        {!notes ? <p role="status" className="text-sm text-gv-muted">Loading...</p> : (
          <>
            <section>
              <h3 className="font-bold text-gv-text">New words</h3>
              <p className="text-sm text-gv-muted">Approve a word only if you are sure of its meaning. After that, AI Help stops asking about it.</p>
              {words.length === 0 && <p className="mt-2 text-sm text-gv-muted">No new words.</p>}
              <ul className="mt-2 divide-y divide-gv-border">
                {words.map((n) => (
                  <li key={n._id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-gv-text"><bdi>{n.phrase}</bdi> = {n.problem}</p>
                      <p className="text-sm text-gv-muted break-words"><bdi>{n.question}</bdi></p>
                      <p className="text-xs text-gv-muted">Said {n.count} {n.count === 1 ? 'time' : 'times'}</p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" disabled={saving === n._id} onClick={() => setStatus(n._id, 'approved')} className={`${btn} bg-gv-primary text-white hover:bg-gv-primary-dark`}>Approve</button>
                      <button type="button" disabled={saving === n._id} onClick={() => setStatus(n._id, 'rejected')} className={`${btn} border border-gv-border text-gv-text hover:bg-gv-bg`}>Remove</button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            {wrong.length > 0 && (
              <section>
                <h3 className="font-bold text-gv-text">Answers marked wrong</h3>
                <ul className="mt-2 divide-y divide-gv-border">
                  {wrong.map((n) => (
                    <li key={n._id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0 text-sm"><p className="font-bold text-gv-text break-words"><bdi>{n.question || 'Photo'}</bdi></p><p className="text-gv-muted break-words"><bdi>{n.answer}</bdi></p></div>
                      <button type="button" disabled={saving === n._id} onClick={() => setStatus(n._id, 'rejected')} className={`${btn} shrink-0 border border-gv-border text-gv-text hover:bg-gv-bg`}>Seen</button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {notes.approved.length > 0 && (
              <section>
                <h3 className="font-bold text-gv-text">Approved words</h3>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {notes.approved.map((n) => (
                    <li key={n._id} className="inline-flex items-center gap-1.5 rounded-full border border-gv-border bg-gv-bg ps-3 pe-1 py-1 text-sm">
                      <span><bdi className="font-bold">{n.phrase}</bdi> = {n.problem}</span>
                      <button type="button" disabled={saving === n._id} onClick={() => setStatus(n._id, 'rejected')} aria-label={`Remove ${n.phrase}`} className="p-1 rounded-full text-red-600 hover:bg-red-50"><HiOutlineX className="w-4 h-4" /></button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </>
  )
}

export default function WordsModal({ open, onClose }) {
  return <Modal open={open} onClose={onClose} size="lg">{open && <Words onClose={onClose} />}</Modal>
}
