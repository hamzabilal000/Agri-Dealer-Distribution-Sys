import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { HiOutlineCamera, HiOutlinePhotograph, HiOutlinePaperAirplane, HiOutlineX, HiOutlineRefresh, HiOutlineLightningBolt, HiOutlineDocumentText, HiOutlineUsers, HiOutlineChartBar } from 'react-icons/hi'
import api, { ONE_MINUTE } from '../services/api.js'
import { useAiInfo } from '../utils/useAiInfo.js'
import { newId, savedText } from '../utils/useFormId.js'
import { shrinkPhoto } from '../utils/photo.js'
import { loadChat, saveChat, dropChat } from '../utils/savedChat.js'
import { useAuth } from '../context/AuthContext.jsx'
import { AnswerCard, ConfirmCard } from '../components/ai/AnswerCards.jsx'
import WordsModal from '../components/ai/WordsModal.jsx'
import QuestionsModal from '../components/ai/QuestionsModal.jsx'
import CameraModal from '../components/ai/CameraModal.jsx'
import { textDir, words } from '../components/ai/labels.js'

const START = [
  { icon: HiOutlineCamera, title: 'Photo khenchein', urdu: 'کیمرے سے تصویر لیں', open: 'camera' },
  { icon: HiOutlinePhotograph, title: 'Photo chunein', urdu: 'گیلری سے تصویر چنیں', open: 'gallery' },
  { icon: HiOutlineLightningBolt, title: 'Fasal ka masla', urdu: 'فصل کا مسئلہ', send: 'Fasal ka masla' },
  { icon: HiOutlineDocumentText, title: 'Bill banana hai', urdu: 'بل بنانا ہے', type: '2 botal Acephate ka bill banao' },
  { icon: HiOutlineUsers, title: 'Udhar kis ne dena hai?', urdu: 'ادھار کس نے دینا ہے؟', send: 'Sab ka udhaar dikhao' },
  { icon: HiOutlineChartBar, title: 'Aaj ki sale', urdu: 'آج کی سیل', send: 'Aaj ki sale' },
]

export default function AIPrediction() {
  const branchId = useAuth().selectedBranch?._id || ''
  const [saved] = useState(() => loadChat(branchId, newId)) // the chat from before a refresh
  const [messages, setMessages] = useState(saved?.messages || [])
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState('')
  const [wordsOpen, setWordsOpen] = useState(false)
  const [questionsOpen, setQuestionsOpen] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(null) // the question that waits for its answer
  const { info, status: aiStatus, check: loadInfo, answered } = useAiInfo()
  const chatState = useRef(saved?.state || {})
  const chatId = useRef(saved?.chatId || '') // the same for all questions of one chat, for the list of questions
  const lastPhoto = useRef('')
  const fileRef = useRef(null)
  const phoneCameraRef = useRef(null)
  const inputRef = useRef(null)
  const listRef = useRef(null)
  const lastRef = useRef(null)
  const nextId = useRef(Math.max(0, ...(saved?.messages || []).map((m) => m.id)) + 1)

  // Runs after every change, also of a card, so a refresh finds the chat as it is on the screen.
  // Only opening the page is no change, so the 12 hours do not start again.
  useEffect(() => { if (messages !== saved?.messages) saveChat({ messages, asking, state: chatState.current, chatId: chatId.current, branchId }) }, [messages, asking, branchId, saved])

  // Show the START of the newest message, so a long answer is read from the top
  useEffect(() => {
    if (lastRef.current && listRef.current) listRef.current.scrollTo({ top: lastRef.current.offsetTop - 12, behavior: 'smooth' })
  }, [messages.length, busy])

  const add = (message) => setMessages((prev) => {
    // A new bill replaces an older one that was never confirmed
    const older = message.actions?.length
      ? prev.map((m) => (m.actions ? { ...m, actions: m.actions.map((a) => (a.status || a.unsure ? a : { ...a, status: 'replaced' })) } : m))
      : prev
    return [...older, { id: nextId.current++, ...message }]
  })

  const ask = async ({ message = '', image = '', quick = false, bill = null, show }) => {
    if (busy || (!message && !image && !bill)) return
    const history = messages.filter((m) => !m.failed).slice(-8).map((m) => ({ role: m.role, content: m.memory || m.text }))
    add({ role: 'user', text: show ?? message, image: show === undefined || image === photo ? image : '' })
    setBusy(true)
    if (!chatId.current) chatId.current = newId()
    setAsking({ message, image, quick, bill, show })
    try {
      if (image) lastPhoto.current = image
      // The assistant asked which crop is in the photo, so the same photo goes along with the answer
      const waitingForCrop = chatState.current.photo && chatState.current.waiting === 'crop'
      const { data } = await api.post('/predict/agent-chat', {
        message, history, quick, bill, chatId: chatId.current, state: chatState.current, imageBase64: image || (waitingForCrop && !bill ? lastPhoto.current : null),
      })
      answered()
      chatState.current = data.state || {}
      const shown = (data.cards || []).filter((c) => c.type === 'treatment' || c.type === 'check').map((c) => (c.type === 'check' ? `[asked: ${c.crop}, ${c.problem}?]` : `[shown: ${c.crop}, ${c.problem}, ${c.medicine?.name || 'no medicine in stock'}]`))
      add({ role: 'assistant', text: data.reply, lang: data.lang, cards: data.cards, actions: data.actions?.map((a) => ({ ...a, turnId: data.turnId })), chips: data.chips, turnId: data.turnId, memory: [data.reply, ...shown].join(' ') })
    } catch (err) {
      if (!err.response || err.response.status >= 500) loadInfo() // asleep again, or no internet
      add({ role: 'assistant', failed: true, text: err.response?.data?.message || 'Internet ya AI service ka masla hai. Thori dair baad dobara koshish karein.', retry: { message, image, quick, bill, show } })
    } finally {
      setBusy(false)
      setAsking(null)
    }
  }

  const send = () => {
    const message = text.trim()
    if (busy || (!message && !photo)) return
    ask({ message, image: photo })
    setText(''); setPhoto('')
  }

  const takePhoto = async (file) => {
    setCameraOpen(false)
    try {
      setPhoto(await shrinkPhoto(file))
      inputRef.current?.focus()
    } catch {
      toast.error('Yeh photo khul nahi rahi. JPG ya PNG photo chunein.')
    }
  }

  const pickPhoto = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) takePhoto(file)
  }

  const closeCamera = useCallback(() => setCameraOpen(false), [])
  const openGallery = () => { setCameraOpen(false); fileRef.current?.click() }
  // A phone opens its own camera app, which gives sharper photos. A computer uses the webcam window.
  const openCamera = () => (window.matchMedia('(pointer: coarse)').matches ? phoneCameraRef.current?.click() : setCameraOpen(true))

  const setAction = (id, change) => setMessages((prev) => prev.map((m) => (m.actions ? { ...m, actions: m.actions.map((a) => (a.id === id ? { ...a, ...change } : a)) } : m)))

  // A saved or cancelled bill is closed, so a later price is not about that bill
  const closeBill = (action) => { if (action.type === 'sale') chatState.current = { ...chatState.current, last_bill: null } }

  const confirm = async (action) => {
    setAction(action.id, { status: 'saving', error: '' })
    try {
      const { data } = await api({ method: action.method, url: action.endpoint, data: { ...action.payload, requestId: action.id, aiTurn: action.turnId }, ...ONE_MINUTE })
      const number = data.sale?.invoiceNumber
      setAction(action.id, { status: 'saved', result: savedText(data, number || data.message, number) })
      closeBill(action)
    } catch (err) {
      // Without an answer nobody knows if it was saved. The same id makes a second Confirm safe.
      const answer = err.response?.data?.message
      setAction(action.id, { status: undefined, unsure: !answer, error: answer || words(action.lang).noAnswer })
    }
  }

  const makeBill = (medicine, quantity) => ask({ bill: { product: medicine.inventory_id, quantity }, show: `${quantity || ''} ${medicine.name}: bill`.trim() })

  // Saves the wrong answer for the owner and asks again what is on the plant
  const markWrong = (id, card) => {
    const index = messages.findIndex((m) => m.id === id)
    const question = messages.slice(0, index).reverse().find((m) => m.role === 'user')?.text || ''
    api.post('/predict/wrong', { turnId: messages[index]?.turnId, question, answer: `${card.crop}: ${card.problem}, ${card.medicine?.name || 'no medicine'}` }).then(loadInfo).catch(() => {})
    ask({ message: 'Ghalat hai', quick: true })
  }

  const closeWords = useCallback(() => { setWordsOpen(false); loadInfo() }, [loadInfo])

  const closeQuestions = useCallback(() => setQuestionsOpen(false), [])

  const newChat = () => { dropChat(chatId.current); setMessages([]); chatState.current = {}; chatId.current = ''; lastPhoto.current = '' }

  return (
    <div className="max-w-3xl mx-auto flex flex-col h-full min-h-[430px]">
      <div className="flex items-center justify-between gap-3 pb-2">
        <div>
          <h1 className="text-2xl font-black text-gv-text whitespace-nowrap">AI Help</h1>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" onClick={() => setQuestionsOpen(true)} className="shrink-0 whitespace-nowrap px-3.5 py-2 rounded-xl border border-gv-border bg-white text-sm font-semibold text-gv-text hover:bg-gv-bg">Questions</button>
        {info?.newNotes > 0 && (
          <button type="button" onClick={() => setWordsOpen(true)} className="shrink-0 whitespace-nowrap px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 text-sm font-semibold text-amber-900 hover:bg-amber-100">New words ({info.newNotes})</button>
        )}
        {messages.length > 0 && (
          <button type="button" onClick={newChat} disabled={busy} className="shrink-0 whitespace-nowrap inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gv-border bg-white text-sm font-semibold text-gv-text hover:bg-gv-bg disabled:opacity-60">
            <HiOutlineRefresh className="w-4 h-4" /> New chat
          </button>
        )}
        </div>
      </div>

      {aiStatus === 'starting' && (
        <p role="status" className="animate-fadeIn flex items-center gap-2.5 mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-sm text-amber-900">
          <span className="w-4 h-4 shrink-0 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" /> <span><strong>AI is starting.</strong> This can take about 1 minute.</span>
        </p>
      )}
      {aiStatus === 'down' && (
        <div role="alert" className="flex items-center justify-between gap-3 mb-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2">
          <p className="text-sm font-semibold text-red-700">AI Help is not answering. Please check the internet.</p>
          <button type="button" onClick={loadInfo} className="shrink-0 px-3 py-1.5 rounded-lg bg-red-600 text-white text-sm font-bold hover:bg-red-700">Try again</button>
        </div>
      )}
      {aiStatus === 'ready' && info && !info.smart && <p className="pb-2 text-sm text-amber-700">Basic mode: smart AI is off, please write short and clear</p>}

      <div className="flex-1 min-h-0 flex flex-col bg-white rounded-xl border border-gv-border shadow-sm overflow-hidden">
        <div ref={listRef} role="log" aria-live="polite" className="relative flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-gv-bg/40">
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center gap-5 py-4">
              <div>
                <h2 className="text-xl font-black text-gv-text">Assalam-o-Alaikum! Kya madad chahiye?</h2>
                <p className="font-urdu text-gv-muted mt-1" dir="rtl" lang="ur">اردو، رومن اردو یا انگریزی، جیسے آسان لگے ویسے لکھیں</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 w-full max-w-lg">
                {START.map((s) => (
                  <button
                    key={s.title} type="button" disabled={busy}
                    onClick={() => (s.open === 'camera' ? openCamera() : s.open === 'gallery' ? openGallery() : s.type ? (setText(s.type), inputRef.current?.focus()) : ask({ message: s.send, quick: true }))}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border bg-white px-3 py-4 hover:border-gv-accent hover:shadow-md transition ${s.open ? 'border-gv-accent' : 'border-gv-border'}`}
                  >
                    <s.icon className="w-6 h-6 text-gv-primary" />
                    <span className="text-sm font-bold text-gv-text">{s.title}</span>
                    <span className="font-urdu text-xs text-gv-muted" dir="rtl" lang="ur">{s.urdu}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, index) => {
            const last = index === messages.length - 1
            const dir = textDir(m.role === 'user' && /[\u0600-\u06FF]/.test(m.text || '') ? 'ur' : m.lang)
            if (m.role === 'user') {
              return (
                <div key={m.id} ref={last ? lastRef : null} className="flex justify-end">
                  <div dir={dir.dir} className={`max-w-[85%] rounded-2xl rounded-br-sm bg-gv-primary text-white px-4 py-2.5 text-sm ${dir.className}`}>
                    {m.image && <img src={m.image} alt="Photo you sent" className="max-h-48 rounded-lg mb-1.5" />}
                    {m.hadPhoto && <p className="flex items-center gap-1.5 text-white/80"><HiOutlinePhotograph className="w-4 h-4" /> Photo</p>}
                    {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                  </div>
                </div>
              )
            }
            return (
              <div key={m.id} ref={last ? lastRef : null} className="space-y-3 sm:max-w-[92%]">
                <div dir={dir.dir} lang={dir.lang} className={`w-fit max-w-full rounded-2xl rounded-bl-sm border px-4 py-2.5 text-[15px] leading-relaxed ${m.failed ? 'bg-red-50 border-red-200 text-red-800' : 'bg-white border-gv-border text-gv-text'} ${dir.className}`}>
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  {m.failed && m.retry && last && (
                    <button type="button" onClick={() => { setMessages((prev) => prev.slice(0, -2)); ask(m.retry) }} className="mt-2 font-bold underline underline-offset-4">Dobara koshish karein</button>
                  )}
                </div>
                {m.cards?.map((card, i) => <AnswerCard key={i} card={card} onBill={makeBill} onWrong={last ? () => markWrong(m.id, card) : null} busy={busy} />)}
                {m.actions?.map((a) => <ConfirmCard key={a.id} action={a} onConfirm={() => confirm(a)} onCancel={() => { setAction(a.id, { status: 'cancelled' }); closeBill(a) }} />)}
                {last && !busy && m.chips?.length > 0 && (
                  <div dir={dir.dir} className={`flex flex-wrap gap-2 ${dir.className}`}>
                    {m.chips.map((c) => (
                      <button key={c.label} type="button" onClick={() => ask({ message: c.send, quick: true, show: c.label })} className="px-4 py-2 rounded-full border border-gv-accent/50 bg-white text-sm font-semibold text-gv-primary hover:bg-gv-accent/10 transition">{c.label}</button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}

          {busy && (
            <div role="status" className="w-fit flex items-center gap-2.5 rounded-2xl border border-gv-border bg-white px-4 py-2.5 text-sm text-gv-muted">
              <span className="w-4 h-4 border-2 border-gv-primary border-t-transparent rounded-full animate-spin" /> Dekh raha hoon...
            </div>
          )}
        </div>

        <div className="border-t border-gv-border p-3 space-y-2">
          {photo && (
            <div className="flex items-center gap-3 w-fit rounded-xl border border-gv-border bg-gv-bg p-2 pe-3">
              <img src={photo} alt="Photo to send" className="w-14 h-14 rounded-lg object-cover" />
              <span className="text-sm text-gv-text">Photo tayyar hai. Send dabayein.</span>
              <button type="button" onClick={() => setPhoto('')} aria-label="Remove photo" className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"><HiOutlineX className="w-4 h-4" /></button>
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); send() }} className="flex items-center gap-2">
            <input ref={fileRef} type="file" accept="image/*" onChange={pickPhoto} className="hidden" />
            <input ref={phoneCameraRef} type="file" accept="image/*" capture="environment" onChange={pickPhoto} className="hidden" />
            <button type="button" onClick={openCamera} aria-label="Take a photo" title="Take a photo" className="p-2.5 sm:p-3 rounded-xl border border-gv-border text-gv-primary hover:bg-gv-bg transition"><HiOutlineCamera className="w-6 h-6" /></button>
            <button type="button" onClick={openGallery} aria-label="Choose a photo" title="Choose a photo" className="p-2.5 sm:p-3 rounded-xl border border-gv-border text-gv-primary hover:bg-gv-bg transition"><HiOutlinePhotograph className="w-6 h-6" /></button>
            <input
              ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} dir="auto" maxLength={2000} aria-label="Your message"
              placeholder="Yahan likhein..."
              className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-gv-border bg-white text-base focus:outline-none focus:ring-2 focus:ring-gv-accent/40"
            />
            <button type="submit" disabled={busy || (!text.trim() && !photo)} aria-label="Send" className="p-3 sm:px-5 rounded-xl bg-gv-primary text-white font-bold hover:bg-gv-primary-dark transition disabled:opacity-50">
              <HiOutlinePaperAirplane className="w-6 h-6 rotate-90" />
            </button>
          </form>
        </div>
      </div>

      <WordsModal open={wordsOpen} onClose={closeWords} />
      <QuestionsModal open={questionsOpen} onClose={closeQuestions} />
      <CameraModal open={cameraOpen} onPhoto={takePhoto} onClose={closeCamera} onGallery={openGallery} />
    </div>
  )
}
