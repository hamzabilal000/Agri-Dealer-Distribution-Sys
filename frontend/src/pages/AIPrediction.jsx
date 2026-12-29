import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { HiOutlineRefresh, HiOutlineClipboardList, HiOutlineArrowDown } from 'react-icons/hi'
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
import AiFace from '../components/ai/AiFace.jsx'
import Welcome from '../components/ai/Welcome.jsx'
import Composer from '../components/ai/Composer.jsx'
import { Thinking, UserBubble, Words } from '../components/ai/Messages.jsx'
import { textDir, words } from '../components/ai/labels.js'

const STATUS = {
  checking: ['bg-gray-300', 'Checking...'],
  starting: ['bg-amber-400 animate-pulse', 'Starting'],
  ready: ['bg-emerald-500', 'Ready'],
  down: ['bg-red-500', 'Not answering'],
}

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
  const endRef = useRef(null)
  const [firstNew] = useState(() => Math.max(0, ...(saved?.messages || []).map((m) => m.id)) + 1) // older messages come from before a refresh
  const nextId = useRef(firstNew)
  const [below, setBelow] = useState(false) // something is hidden below the screen

  // Runs after every change, also of a card, so a refresh finds the chat as it is on the screen.
  // Only opening the page is no change, so the 12 hours do not start again.
  useEffect(() => { if (messages !== saved?.messages) saveChat({ messages, asking, state: chatState.current, chatId: chatId.current, branchId }) }, [messages, asking, branchId, saved])

  // Show the START of the newest message, so a long answer is read from the top
  useEffect(() => {
    if (lastRef.current && listRef.current) listRef.current.scrollTo({ top: lastRef.current.offsetTop - 12, behavior: 'smooth' })
  }, [messages.length, busy])

  useEffect(() => {
    const watch = new IntersectionObserver(([end]) => setBelow(!end.isIntersecting), { root: listRef.current, rootMargin: '0px 0px 40px 0px' })
    watch.observe(endRef.current)
    return () => watch.disconnect()
  }, [])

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

  const empty = messages.length === 0
  const [dot, statusText] = STATUS[aiStatus]
  const topButton = 'shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full border px-3 sm:px-3.5 py-2 text-sm font-semibold disabled:opacity-60'

  return (
    <div className="ai-page max-w-4xl mx-auto flex flex-col h-full min-h-[380px]">
      <div className="flex items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {!empty && <AiFace size={38} thinking={busy} />}
          <div>
            <h1 className="text-xl font-black text-gv-text whitespace-nowrap leading-tight">AI Help</h1>
            <p className="flex items-center gap-1.5 text-xs font-medium text-gv-muted whitespace-nowrap"><span className={`w-2 h-2 rounded-full transition-colors duration-500 ${dot}`} />{statusText}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {info?.newNotes > 0 && (
            <button type="button" onClick={() => setWordsOpen(true)} className={`${topButton} ${empty ? '' : 'max-sm:hidden'} border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100`}>New words ({info.newNotes})</button>
          )}
          <button type="button" onClick={() => setQuestionsOpen(true)} className={`${topButton} border-gv-border bg-white text-gv-text hover:border-gv-accent`}><HiOutlineClipboardList className="w-4 h-4" /> Questions</button>
          {!empty && (
            <button type="button" onClick={newChat} disabled={busy} className={`${topButton} animate-scaleIn group border-gv-primary bg-gv-primary text-white hover:bg-gv-primary-dark`}>
              <HiOutlineRefresh className="w-4 h-4 transition-transform duration-500 group-hover:-rotate-180" /> New chat
            </button>
          )}
        </div>
      </div>

      {aiStatus === 'starting' && (
        <p role="status" className="animate-fadeInDown flex items-center gap-2.5 mb-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-sm text-amber-900">
          <span className="w-4 h-4 shrink-0 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" /> <span><strong>AI is starting.</strong> This can take about 1 minute.</span>
        </p>
      )}
      {aiStatus === 'down' && (
        <div role="alert" className="flex items-center justify-between gap-3 mb-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2">
          <p className="text-sm font-semibold text-red-700">AI Help is not answering. Please check the internet.</p>
          <button type="button" onClick={loadInfo} className="shrink-0 px-3.5 py-1.5 rounded-full bg-red-600 text-white text-sm font-bold hover:bg-red-700">Try again</button>
        </div>
      )}
      {aiStatus === 'ready' && info && !info.smart && <p className="pb-2 text-sm text-amber-700">Basic mode: smart AI is off, please write short and clear</p>}

      <div className="relative flex-1 min-h-0">
        <div ref={listRef} role="log" aria-live="polite" className="ai-list absolute inset-0 overflow-y-auto overflow-x-hidden flex flex-col gap-4 px-1 py-4">
          {empty && (
            <Welcome busy={busy} onCamera={openCamera} onGallery={openGallery} onAsk={(message) => ask({ message, quick: true })} onType={(example) => { setText(example); inputRef.current?.focus() }} />
          )}

          {messages.map((m, index) => {
            const last = index === messages.length - 1
            const fresh = m.id >= firstNew
            const dir = textDir(m.role === 'user' && /[\u0600-\u06FF]/.test(m.text || '') ? 'ur' : m.lang)
            if (m.role === 'user') {
              return (
                <div key={m.id} ref={last ? lastRef : null} className={`shrink-0 flex justify-end ${fresh ? 'message-out' : ''}`}>
                  <UserBubble message={m} dir={dir} scanning={busy && last} />
                </div>
              )
            }
            return (
              <div key={m.id} ref={last ? lastRef : null} className={`shrink-0 flex items-start gap-2.5 ${fresh ? 'message-in' : ''}`}>
                <span className="hidden sm:block shrink-0 mt-0.5"><AiFace /></span>
                <div className="min-w-0 flex-1 max-w-2xl space-y-3">
                  <div dir={dir.dir} lang={dir.lang} className={`w-fit max-w-full rounded-3xl rounded-tl-md border px-4 py-2.5 text-[15px] leading-relaxed shadow-sm ${m.failed ? 'bg-red-50 border-red-200 text-red-800' : 'bg-white border-gv-border text-gv-text'} ${dir.className}`}>
                    <p className="whitespace-pre-wrap break-words"><Words text={m.text} fresh={fresh} /></p>
                    {m.failed && m.retry && last && (
                      <button type="button" onClick={() => { setMessages((prev) => prev.slice(0, -2)); ask(m.retry) }} className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700"><HiOutlineRefresh className="w-4 h-4" /> Dobara koshish karein</button>
                    )}
                  </div>
                  {m.cards?.map((card, i) => <AnswerCard key={i} card={card} fresh={fresh} onBill={makeBill} onWrong={last ? () => markWrong(m.id, card) : null} busy={busy} />)}
                  {m.actions?.map((a) => <ConfirmCard key={a.id} action={a} onConfirm={() => confirm(a)} onCancel={() => { setAction(a.id, { status: 'cancelled' }); closeBill(a) }} />)}
                  {last && !busy && m.chips?.length > 0 && (
                    <div dir={dir.dir} className={`flex flex-wrap gap-2 rise-each ${dir.className}`}>
                      {m.chips.map((c) => (
                        <button key={c.label} type="button" onClick={() => ask({ message: c.send, quick: true, show: c.label })} className="lift px-4 py-2 rounded-full border-2 border-gv-accent/60 bg-white text-sm font-bold text-gv-primary hover:bg-gv-accent hover:border-gv-accent hover:text-white">{c.label}</button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          })}

          {busy && <div className="shrink-0"><Thinking photo={Boolean(asking?.image)} /></div>}
          <span ref={endRef} aria-hidden="true" className="shrink-0 block h-px" />
        </div>
        {!empty && below && (
          <button type="button" onClick={() => listRef.current.scrollBy({ top: listRef.current.clientHeight * 0.8, behavior: 'smooth' })} aria-label="Show more below" className="ai-down animate-scaleIn"><HiOutlineArrowDown className="w-5 h-5" /></button>
        )}
      </div>

      <input ref={fileRef} type="file" accept="image/*" onChange={pickPhoto} className="hidden" />
      <input ref={phoneCameraRef} type="file" accept="image/*" capture="environment" onChange={pickPhoto} className="hidden" />
      <Composer text={text} setText={setText} photo={photo} setPhoto={setPhoto} busy={busy} first={empty} onSend={send} onCamera={openCamera} onGallery={openGallery} inputRef={inputRef} />

      <WordsModal open={wordsOpen} onClose={closeWords} />
      <QuestionsModal open={questionsOpen} onClose={closeQuestions} />
      <CameraModal open={cameraOpen} onPhoto={takePhoto} onClose={closeCamera} onGallery={openGallery} />
    </div>
  )
}
