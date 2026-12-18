import { useState, useEffect, useRef } from 'react'
import ReactMarkdown from 'react-markdown'
import api from '../services/api.js'
import toast from 'react-hot-toast'
import {
  HiOutlineCamera,
  HiOutlinePaperAirplane,
  HiOutlineCheckCircle,
  HiOutlineXCircle,
  HiOutlinePhotograph,
  HiOutlineBeaker,
  HiOutlineExclamation,
  HiOutlineChatAlt2,
  HiOutlineCollection,
  HiOutlineSearch,
  HiOutlineX,
  HiOutlinePlus,
} from 'react-icons/hi'

const LAND_UNITS = [
  { value: 'killa', label: 'Killa' },
  { value: 'acre', label: 'Acre' },
  { value: 'kanal', label: 'Kanal' },
  { value: 'marla', label: 'Marla' },
  { value: 'murabba', label: 'Murabba' },
]

const QUICK_PROMPTS = [
  { label: 'Cotton whitefly, 5 killa', text: 'Cotton par whitefly (safed makhi) hai, 5 killay ke liye best medicine aur dosage batao' },
  { label: 'Wheat yellow rust, 3 acre', text: 'Wheat crop has Yellow Rust on 3 acres. Which fungicide is best and how many packs do I need?' },
  { label: "Today's sales & alerts", text: "Show today's sales summary, cash collected, stock value, and any low-stock or expiring items." },
  { label: 'Customer khata', text: 'Check customer khata and tell me who owes money right now.' },
]

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

const money = (n) => `Rs ${Number(n || 0).toLocaleString()}`

// ── Markdown renderer: no raw * or # ever shown ─────────────────────────────
const mdComponents = {
  h1: ({ children }) => <h4 className="mt-3 mb-1 text-sm font-bold text-gv-primary first:mt-0">{children}</h4>,
  h2: ({ children }) => <h4 className="mt-3 mb-1 text-sm font-bold text-gv-primary first:mt-0">{children}</h4>,
  h3: ({ children }) => <h4 className="mt-3 mb-1 text-sm font-bold text-gv-primary first:mt-0">{children}</h4>,
  h4: ({ children }) => <h4 className="mt-3 mb-1 text-sm font-bold text-gv-primary first:mt-0">{children}</h4>,
  p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="list-disc pl-5 mb-2 space-y-1">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal pl-5 mb-2 space-y-1">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-bold text-gv-text">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  hr: () => <hr className="my-3 border-gv-border" />,
  code: ({ children }) => <span className="font-semibold">{children}</span>,
}

function Markdown({ children, light = false }) {
  return (
    <div className={`text-sm ${light ? 'text-white' : 'text-gv-text'}`}>
      <ReactMarkdown components={mdComponents}>{String(children || '')}</ReactMarkdown>
    </div>
  )
}

// ── Highlight box: land, quantity, bill ─────────────────────────────────────
function DosageBox({ med }) {
  const d = med.dosage || {}
  return (
    <div className="grid grid-cols-3 gap-2 rounded-lg bg-gv-bg border border-gv-border p-3 text-center">
      <div>
        <p className="text-[10px] font-semibold uppercase text-gv-muted">Land</p>
        <p className="text-sm font-bold text-gv-text">{d.input_area_value} {d.input_area_unit}</p>
      </div>
      <div>
        <p className="text-[10px] font-semibold uppercase text-gv-muted">Needed</p>
        <p className="text-sm font-bold text-gv-text">{d.packs_required} {med.unit}</p>
        <p className="text-[10px] text-gv-muted">{d.total_dose_display} in {d.water_liters_required}L water</p>
      </div>
      <div>
        <p className="text-[10px] font-semibold uppercase text-gv-muted">Total Bill</p>
        <p className="text-sm font-black text-gv-primary">{money(d.total_estimated_cost_pkr)}</p>
      </div>
    </div>
  )
}

function MedicineCard({ med, best, onStageSale }) {
  return (
    <div className={`rounded-xl border p-4 space-y-3 bg-white ${best ? 'border-gv-accent' : 'border-gv-border'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] text-gv-muted">{med.company_name}</p>
          <h5 className="font-bold text-gv-text leading-tight">{med.product_name}</h5>
          <p className="text-xs text-gv-muted">{med.active_ingredient}</p>
        </div>
        {best && <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">BEST MATCH</span>}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gv-muted">
        <span>In stock: <strong className="text-gv-text">{med.quantity_in_stock} {med.unit}</strong></span>
        <span>Pack: <strong className="text-gv-text">{med.packaging_size}</strong></span>
        <span>Price: <strong className="text-gv-text">{money(med.sale_price_per_unit)}</strong></span>
      </div>
      <DosageBox med={med} />
      {med.why_best && <p className="text-xs text-gv-muted leading-relaxed">{med.why_best}</p>}
      {onStageSale && (
        <button
          onClick={() => onStageSale(med)}
          className="w-full py-2 rounded-xl bg-gv-primary text-white font-semibold text-xs hover:bg-gv-primary-dark transition"
        >
          Make Sale Bill ({med.dosage?.packs_required} {med.unit})
        </button>
      )}
    </div>
  )
}

function PrescriptionCard({ prescription, hasStock }) {
  if (!prescription) return null
  const ref = prescription.reference_dosage_for_land
  return (
    <div className="rounded-xl border border-gv-border bg-white p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h5 className="text-sm font-bold text-gv-text flex items-center gap-2">
          <HiOutlineBeaker className="w-4 h-4 text-gv-primary" />
          {hasStock ? 'Treatment Guide' : 'Recommended Treatment (not in your stock)'}
        </h5>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <p className="text-[10px] font-semibold uppercase text-gv-muted">Active Chemicals</p>
          <p className="font-semibold text-gv-text">{(prescription.recommended_active_ingredients || []).join(', ')}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase text-gv-muted">Market Brands</p>
          <p className="font-semibold text-gv-text">{(prescription.market_reference_brands_pk || []).join(', ')}</p>
        </div>
      </div>
      {ref && (
        <div className="rounded-lg bg-gv-bg border border-gv-border p-3 text-xs">
          <p className="text-[10px] font-semibold uppercase text-gv-muted">
            Dose for {ref.input_area_value} {ref.input_area_unit}
          </p>
          <p className="font-bold text-gv-text">
            {ref.total_chemical_needed} of {ref.primary_chemical} in {ref.water_liters_required}L water
          </p>
        </div>
      )}
      {prescription.application_and_cultural_care && (
        <p className="text-xs text-gv-text leading-relaxed"><strong>How to apply:</strong> {prescription.application_and_cultural_care}</p>
      )}
      {prescription.safety_and_phi && (
        <p className="text-xs text-amber-800 leading-relaxed"><strong>Safety:</strong> {prescription.safety_and_phi}</p>
      )}
    </div>
  )
}

function StockResults({ stockMatches, onStageSale }) {
  const alternatives = stockMatches?.in_stock_alternatives || []
  return (
    <div className="space-y-3">
      {alternatives.length > 0 ? (
        <>
          <h4 className="text-sm font-bold text-gv-text">Available in Your Stock</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {alternatives.slice(0, 4).map((med, i) => (
              <MedicineCard key={med.inventory_id || i} med={med} best={i === 0} onStageSale={onStageSale} />
            ))}
          </div>
        </>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          No matching medicine found in your current stock.
        </div>
      )}
      <PrescriptionCard prescription={stockMatches?.general_prescription} hasStock={alternatives.length > 0} />
    </div>
  )
}

function DiagnosisPanel({ vision, agronomy, stockMatches, onStageSale, onAskAgent }) {
  const top = vision?.top_prediction
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-gv-border shadow-sm p-5 space-y-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <p className="text-[11px] font-semibold uppercase text-gv-muted">{agronomy?.category || 'Diagnosis'}</p>
            <h3 className="text-lg font-black text-gv-text">{top?.display_name || agronomy?.display_name}</h3>
          </div>
          {top && (
            <span className="px-3 py-1 rounded-full bg-gv-bg border border-gv-border text-xs font-bold text-gv-primary">
              {top.confidence_pct}% sure
            </span>
          )}
        </div>
        {vision?.low_confidence && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 space-y-1">
            <p className="font-bold flex items-center gap-1.5"><HiOutlineExclamation className="w-4 h-4" /> Not fully sure, please confirm with the farmer:</p>
            <ul className="list-disc pl-5">
              {(vision.clarifying_questions || []).map((q, i) => <li key={i}>{q}</li>)}
            </ul>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="bg-gv-bg rounded-lg p-3">
            <p className="text-[10px] font-semibold uppercase text-gv-muted mb-1">Problem</p>
            <p className="text-gv-text leading-relaxed">{agronomy?.problem_summary}</p>
            {agronomy?.symptoms && <p className="text-gv-muted mt-1.5"><strong>Signs:</strong> {agronomy.symptoms}</p>}
          </div>
          <div className="bg-gv-bg rounded-lg p-3">
            <p className="text-[10px] font-semibold uppercase text-gv-muted mb-1">Roman Urdu</p>
            <p className="text-gv-text leading-relaxed">{agronomy?.urdu_summary}</p>
          </div>
        </div>
        {onAskAgent && (
          <button
            onClick={() => onAskAgent(agronomy?.display_name)}
            className="px-4 py-2 rounded-xl border border-gv-border text-gv-primary hover:bg-gv-bg text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <HiOutlineChatAlt2 className="w-4 h-4" /> Ask the assistant
          </button>
        )}
      </div>
      <StockResults stockMatches={stockMatches} onStageSale={onStageSale} />
    </div>
  )
}

export default function AIPrediction() {
  const [activeTab, setActiveTab] = useState('agent')
  const [modelInfo, setModelInfo] = useState(null)
  const [seeding, setSeeding] = useState(false)

  const [areaValue, setAreaValue] = useState('1')
  const [areaUnit, setAreaUnit] = useState('killa')

  // Assistant chat
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Assalam-o-Alaikum! Fasal ya beemari ke bare mein poochiye, ya pattay ki **photo** bhejiye. Main aap ki zameen (killa / acre / kanal) ke hisaab se dawai, dosage aur total bill bata dunga. Sales, khata aur stock ke kaam bhi kar sakta hoon.',
    },
  ])
  const [chatInput, setChatInput] = useState('')
  const [chatImageFile, setChatImageFile] = useState(null)
  const [chatImagePreview, setChatImagePreview] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [executingActionId, setExecutingActionId] = useState(null)
  const chatEndRef = useRef(null)
  const chatFileRef = useRef(null)
  const msgSeqRef = useRef(1)
  const nextMsgId = (prefix) => `${prefix}_${msgSeqRef.current++}`

  // Photo scan
  const [scanPreview, setScanPreview] = useState('')
  const [scanBase64, setScanBase64] = useState('')
  const [scanLoading, setScanLoading] = useState(false)
  const [scanResult, setScanResult] = useState(null)
  const scanFileRef = useRef(null)

  // Disease guide
  const [selectedCrop, setSelectedCrop] = useState('')
  const [selectedDisease, setSelectedDisease] = useState('')
  const [catalogSearch, setCatalogSearch] = useState('')
  const [catalogLoading, setCatalogLoading] = useState(false)
  const [catalogResult, setCatalogResult] = useState(null)

  const loadModelInfo = async () => {
    try {
      const { data } = await api.get('/predict/model-info')
      setModelInfo(data)
    } catch {
      toast.error('AI service is offline. Please start the AI service.')
    }
  }

  useEffect(() => {
    let active = true
    api
      .get('/predict/model-info')
      .then(({ data }) => { if (active) setModelInfo(data) })
      .catch(() => { if (active) toast.error('AI service is offline. Please start the AI service.') })
    return () => { active = false }
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, chatLoading])

  const handleSeedStock = async () => {
    setSeeding(true)
    try {
      const { data } = await api.post('/predict/seed-agronomy-stock')
      toast.success(data.message || 'Sample pesticides added')
      loadModelInfo()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not add sample pesticides')
    } finally {
      setSeeding(false)
    }
  }

  // ── Chat ──
  const handleChatFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setChatImagePreview(await fileToBase64(file))
      setChatImageFile(file)
    } catch {
      toast.error('Could not read image file')
    }
  }

  const sendAgentMessage = async (overrideText = null) => {
    const text = (overrideText !== null ? overrideText : chatInput).trim()
    const attachedImg = overrideText !== null ? '' : chatImagePreview
    if (!text && !attachedImg) return

    const userMsg = {
      id: nextMsgId('u'),
      role: 'user',
      content: text || 'Please check this crop photo and tell me the best medicine.',
      image: attachedImg || null,
    }
    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }))

    setMessages((prev) => [...prev, userMsg])
    if (overrideText === null) {
      setChatInput('')
      setChatImageFile(null)
      setChatImagePreview('')
      if (chatFileRef.current) chatFileRef.current.value = ''
    }

    setChatLoading(true)
    try {
      const { data } = await api.post('/predict/agent-chat', {
        message: userMsg.content,
        history: historyPayload,
        imageBase64: attachedImg || null,
        areaValue: Number(areaValue) || 1,
        areaUnit,
      })
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId('a'),
          role: 'assistant',
          content: data.reply || 'Done.',
          diagnosis: data.diagnosis || null,
          recommendations: data.recommendations || null,
          pendingAction: data.pending_action || null,
          actionStatus: data.pending_action ? 'pending' : null,
        },
      ])
    } catch (err) {
      const errMsg = err.response?.data?.message || 'The assistant could not reply. Please check that the AI service is running.'
      toast.error(errMsg)
      setMessages((prev) => [...prev, { id: nextMsgId('err'), role: 'assistant', content: `Sorry, ${errMsg}` }])
    } finally {
      setChatLoading(false)
    }
  }

  const handleConfirmPendingAction = async (msgId, action) => {
    setExecutingActionId(msgId)
    try {
      const { data } = await api({
        method: (action.method || 'POST').toLowerCase(),
        url: action.endpoint,
        data: action.payload,
      })
      toast.success(data.message || 'Done')
      const refText = data.sale?.invoiceNumber
        ? `Invoice ${data.sale.invoiceNumber} created and stock updated.`
        : data.message || 'Saved successfully.'
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'confirmed', actionResultText: refText } : m)))
      loadModelInfo()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action failed')
    } finally {
      setExecutingActionId(null)
    }
  }

  const handleCancelPendingAction = (msgId) => {
    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'cancelled' } : m)))
    toast('Cancelled. Nothing was saved.')
  }

  const handleStageSaleFromMedicine = (med) => {
    if (!med?.product_name) return
    const qty = Math.max(1, Number(med.dosage?.packs_required || 1))
    setActiveTab('agent')
    sendAgentMessage(`Create a cash sale invoice for ${qty} ${med.unit || 'bottles'} of ${med.product_name} for Walk-in Customer.`)
  }

  // ── Scanner ──
  const runImageDiagnosis = async (b64, av = areaValue, au = areaUnit) => {
    if (!b64) return
    setScanLoading(true)
    try {
      const { data } = await api.post('/predict/diagnose', { imageBase64: b64, areaValue: Number(av) || 1, areaUnit: au })
      setScanResult(data)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not check the image')
    } finally {
      setScanLoading(false)
    }
  }

  const handleScannerFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const b64 = await fileToBase64(file)
      setScanPreview(b64)
      setScanBase64(b64)
      runImageDiagnosis(b64, areaValue, areaUnit)
    } catch {
      toast.error('Could not read image')
    }
  }

  // ── Disease guide ──
  const runCatalogRecommend = async (crop, disease, av = areaValue, au = areaUnit) => {
    if (!crop || !disease) return
    setCatalogLoading(true)
    try {
      const { data } = await api.post('/predict', { crop, disease, areaValue: Number(av) || 1, areaUnit: au })
      setCatalogResult(data)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load recommendation')
    } finally {
      setCatalogLoading(false)
    }
  }

  const cropNames = modelInfo?.crops ? Object.keys(modelInfo.crops) : []
  const filteredDiseases = (() => {
    if (!modelInfo?.crops) return []
    const entries = selectedCrop
      ? (modelInfo.crops[selectedCrop] || []).map((d) => ({ ...d, crop: selectedCrop }))
      : Object.entries(modelInfo.crops).flatMap(([c, list]) => list.map((d) => ({ ...d, crop: c })))
    if (!catalogSearch.trim()) return entries
    const q = catalogSearch.toLowerCase()
    return entries.filter((e) => e.display_name.toLowerCase().includes(q))
  })()

  const needsSeed = modelInfo && Number(modelInfo.agronomy_ready_count || 0) === 0

  const TABS = [
    { id: 'agent', icon: HiOutlineChatAlt2, label: 'Assistant' },
    { id: 'scanner', icon: HiOutlineCamera, label: 'Photo Scan' },
    { id: 'catalog', icon: HiOutlineCollection, label: 'Disease Guide' },
  ]

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Page header (same style as Inventory) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gv-text">AI Help</h1>
          <p className="text-sm text-gv-muted">Crop problems, medicine, dosage and shop tasks</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {needsSeed && (
            <button
              onClick={handleSeedStock}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gv-border bg-white text-gv-text text-sm font-semibold hover:bg-gv-bg transition disabled:opacity-60"
            >
              <HiOutlinePlus className="w-4 h-4" />
              {seeding ? 'Adding...' : 'Add Sample Pesticides'}
            </button>
          )}
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-gv-border bg-white">
            <span className="text-xs font-semibold text-gv-muted">Land</span>
            <input
              type="number"
              min="0.1"
              step="0.5"
              value={areaValue}
              onChange={(e) => setAreaValue(e.target.value)}
              className="w-16 px-2 py-1 rounded-lg border border-gv-border text-sm font-bold text-center focus:outline-none focus:ring-2 focus:ring-gv-accent/30"
            />
            <select
              value={areaUnit}
              onChange={(e) => setAreaUnit(e.target.value)}
              className="px-2 py-1 rounded-lg border border-gv-border text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-gv-accent/30"
            >
              {LAND_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gv-border">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2.5 text-sm font-semibold flex items-center gap-2 border-b-2 -mb-px transition ${
              activeTab === t.id ? 'border-gv-primary text-gv-primary' : 'border-transparent text-gv-muted hover:text-gv-text'
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      {/* ── ASSISTANT ── */}
      {activeTab === 'agent' && (
        <div className="bg-white rounded-xl border border-gv-border shadow-sm flex flex-col h-[70vh] min-h-[500px] overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-gv-bg/30">
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[94%] sm:max-w-[82%] rounded-2xl px-4 py-3 shadow-sm ${
                    m.role === 'user'
                      ? 'bg-gv-primary text-white rounded-br-sm'
                      : 'bg-white border border-gv-border rounded-bl-sm'
                  }`}
                >
                  {m.image && <img src={m.image} alt="Crop" className="max-h-44 rounded-lg mb-2 object-cover" />}
                  {m.role === 'user' ? (
                    <p className="text-sm whitespace-pre-wrap leading-relaxed">{m.content}</p>
                  ) : (
                    <Markdown>{m.content}</Markdown>
                  )}
                </div>

                {/* 1. Diagnosis (from photo) */}
                {m.diagnosis?.vision?.top_prediction && (
                  <div className="mt-2.5 max-w-[94%] sm:max-w-[82%] w-full bg-white rounded-xl border border-gv-border p-4 shadow-sm">
                    <p className="text-[11px] font-semibold uppercase text-gv-muted">Diagnosis</p>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h4 className="font-bold text-gv-text">{m.diagnosis.vision.top_prediction.display_name}</h4>
                      <span className="px-2.5 py-0.5 rounded-full bg-gv-bg border border-gv-border text-xs font-bold text-gv-primary">
                        {m.diagnosis.vision.top_prediction.confidence_pct}% sure
                      </span>
                    </div>
                  </div>
                )}

                {/* 2 + 3. Medicine, dosage and bill, or treatment guide */}
                {m.recommendations && (m.recommendations.in_stock_alternatives?.length > 0 || m.recommendations.general_prescription) && (
                  <div className="mt-2.5 max-w-[94%] sm:max-w-[82%] w-full">
                    <StockResults stockMatches={m.recommendations} onStageSale={handleStageSaleFromMedicine} />
                  </div>
                )}

                {/* 4. Next step: confirmation */}
                {m.pendingAction && (
                  <div className="mt-2.5 max-w-[94%] sm:max-w-[82%] w-full bg-white rounded-xl border border-gv-border p-4 shadow-sm space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase text-gv-muted">Please confirm</p>
                        <h4 className="font-bold text-gv-text">{m.pendingAction.title}</h4>
                        <p className="text-xs text-gv-muted">{m.pendingAction.description}</p>
                      </div>
                      {m.actionStatus === 'confirmed' && (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center gap-1">
                          <HiOutlineCheckCircle className="w-4 h-4" /> Done
                        </span>
                      )}
                      {m.actionStatus === 'cancelled' && (
                        <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1">
                          <HiOutlineXCircle className="w-4 h-4" /> Cancelled
                        </span>
                      )}
                    </div>
                    <div className="rounded-lg border border-gv-border divide-y divide-gv-border text-xs">
                      {(m.pendingAction.summary || []).map((row, idx) => (
                        <div key={idx} className="flex justify-between px-3 py-2">
                          <span className="text-gv-muted">{row.label}</span>
                          <span className="font-semibold text-gv-text">{row.value}</span>
                        </div>
                      ))}
                    </div>
                    {m.actionStatus === 'pending' && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleConfirmPendingAction(m.id, m.pendingAction)}
                          disabled={executingActionId === m.id}
                          className="flex-1 py-2.5 rounded-xl bg-gv-primary hover:bg-gv-primary-dark text-white font-semibold text-sm transition disabled:opacity-60"
                        >
                          {executingActionId === m.id ? 'Saving...' : 'Confirm'}
                        </button>
                        <button
                          onClick={() => handleCancelPendingAction(m.id)}
                          disabled={executingActionId === m.id}
                          className="px-4 py-2.5 rounded-xl border border-gv-border bg-white hover:bg-gv-bg text-gv-text font-semibold text-sm transition"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                    {m.actionStatus === 'confirmed' && m.actionResultText && (
                      <p className="text-xs font-semibold text-emerald-700">{m.actionResultText}</p>
                    )}
                  </div>
                )}
              </div>
            ))}

            {chatLoading && (
              <div className="flex items-center gap-3 text-xs text-gv-muted bg-white border border-gv-border rounded-2xl px-4 py-3 w-fit">
                <div className="w-4 h-4 border-2 border-gv-primary border-t-transparent rounded-full animate-spin" />
                Checking your stock...
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Composer */}
          <div className="p-3 sm:p-4 border-t border-gv-border bg-white space-y-2.5">
            <div className="flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp.label}
                  onClick={() => sendAgentMessage(qp.text)}
                  disabled={chatLoading}
                  className="px-3 py-1.5 rounded-full border border-gv-border bg-white hover:bg-gv-bg text-xs font-medium text-gv-text transition disabled:opacity-50"
                >
                  {qp.label}
                </button>
              ))}
            </div>

            {chatImagePreview && (
              <div className="flex items-center gap-3 bg-gv-bg px-3 py-2 rounded-xl border border-gv-border w-fit">
                <img src={chatImagePreview} alt="Preview" className="w-12 h-12 rounded-lg object-cover" />
                <p className="text-xs font-semibold text-gv-text truncate max-w-[180px]">{chatImageFile?.name || 'Crop photo'}</p>
                <button
                  onClick={() => {
                    setChatImageFile(null)
                    setChatImagePreview('')
                    if (chatFileRef.current) chatFileRef.current.value = ''
                  }}
                  className="p-1 rounded-lg hover:bg-red-50 text-red-500"
                >
                  <HiOutlineX className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <input ref={chatFileRef} type="file" accept="image/*" onChange={handleChatFileChange} className="hidden" />
              <button
                type="button"
                onClick={() => chatFileRef.current?.click()}
                className="p-3 rounded-xl border border-gv-border bg-white hover:bg-gv-bg text-gv-primary transition"
                title="Attach crop photo"
              >
                <HiOutlinePhotograph className="w-5 h-5" />
              </button>
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    sendAgentMessage()
                  }
                }}
                placeholder="Type your question (English, Roman Urdu or Urdu)..."
                className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-gv-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30"
              />
              <button
                type="button"
                onClick={() => sendAgentMessage()}
                disabled={chatLoading || (!chatInput.trim() && !chatImagePreview)}
                className="px-5 py-3 rounded-xl bg-gv-primary text-white font-semibold text-sm hover:bg-gv-primary-dark disabled:opacity-50 transition flex items-center gap-2"
              >
                <HiOutlinePaperAirplane className="w-4 h-4 rotate-90" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── PHOTO SCAN ── */}
      {activeTab === 'scanner' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 bg-white rounded-xl border border-gv-border p-5 shadow-sm space-y-4 h-fit">
            <div>
              <h2 className="text-base font-bold text-gv-text">Upload Crop Photo</h2>
              <p className="text-xs text-gv-muted">Clear photo of the affected leaf, stem or pest</p>
            </div>
            <input ref={scanFileRef} type="file" accept="image/*" onChange={handleScannerFile} className="hidden" />
            <div
              onClick={() => scanFileRef.current?.click()}
              className="border-2 border-dashed border-gv-border hover:border-gv-accent rounded-xl p-5 text-center cursor-pointer bg-gv-bg/40 transition"
            >
              {scanPreview ? (
                <img src={scanPreview} alt="Crop preview" className="max-h-56 mx-auto rounded-lg object-contain" />
              ) : (
                <div className="py-8 space-y-2">
                  <HiOutlineCamera className="w-10 h-10 text-gv-accent mx-auto" />
                  <p className="text-sm font-semibold text-gv-text">Tap to upload a photo</p>
                  <p className="text-xs text-gv-muted">JPG, PNG or WEBP up to 10 MB</p>
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={!scanBase64 || scanLoading}
              onClick={() => runImageDiagnosis(scanBase64, areaValue, areaUnit)}
              className="w-full py-2.5 rounded-xl bg-gv-primary text-white font-semibold text-sm hover:bg-gv-primary-dark disabled:opacity-50 transition"
            >
              {scanLoading ? 'Checking...' : 'Check Again for Current Land'}
            </button>
          </div>

          <div className="lg:col-span-3 space-y-4">
            {!scanResult && !scanLoading && (
              <div className="bg-white rounded-xl border border-gv-border p-10 text-center shadow-sm">
                <HiOutlinePhotograph className="w-12 h-12 text-gv-accent mx-auto mb-3" />
                <h3 className="text-base font-bold text-gv-text">Upload a photo to begin</h3>
                <p className="text-sm text-gv-muted mt-1">You will see the problem, the best medicine in your stock, dosage and total bill.</p>
              </div>
            )}
            {scanLoading && (
              <div className="bg-white rounded-xl border border-gv-border p-10 text-center shadow-sm">
                <div className="animate-spin rounded-full h-10 w-10 border-4 border-gv-primary border-t-transparent mx-auto mb-3" />
                <p className="text-sm font-semibold text-gv-text">Checking photo and matching your stock...</p>
              </div>
            )}
            {scanResult && !scanLoading && (
              <DiagnosisPanel
                vision={scanResult.vision}
                agronomy={scanResult.agronomy}
                stockMatches={scanResult.stock_matches}
                onStageSale={handleStageSaleFromMedicine}
                onAskAgent={(label) => {
                  setActiveTab('agent')
                  sendAgentMessage(`Explain ${label} in detail for ${areaValue} ${areaUnit} and recommend the best treatment from stock.`)
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* ── DISEASE GUIDE ── */}
      {activeTab === 'catalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 bg-white rounded-xl border border-gv-border p-5 shadow-sm space-y-3 h-fit">
            <h2 className="text-base font-bold text-gv-text">Browse Crops and Problems</h2>
            <select
              value={selectedCrop}
              onChange={(e) => { setSelectedCrop(e.target.value); setSelectedDisease('') }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gv-border bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-gv-accent/30"
            >
              <option value="">All crops</option>
              {cropNames.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <div className="relative">
              <HiOutlineSearch className="w-4 h-4 text-gv-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Search disease or pest..."
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-gv-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30"
              />
            </div>
            <div className="max-h-[420px] overflow-y-auto space-y-1.5 pr-1">
              {filteredDiseases.map((entry) => {
                const isSelected = selectedCrop === entry.crop && selectedDisease === entry.condition
                return (
                  <button
                    key={entry.raw_label}
                    onClick={() => {
                      setSelectedCrop(entry.crop)
                      setSelectedDisease(entry.condition)
                      runCatalogRecommend(entry.crop, entry.condition, areaValue, areaUnit)
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition ${
                      isSelected ? 'bg-gv-primary text-white border-gv-primary' : 'bg-white border-gv-border text-gv-text hover:bg-gv-bg'
                    }`}
                  >
                    <span>{entry.display_name}</span>
                    {entry.is_healthy && (
                      <span className={`text-[10px] px-2 py-0.5 rounded-full ${isSelected ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700'}`}>Healthy</span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="lg:col-span-3">
            {!catalogResult && !catalogLoading && (
              <div className="bg-white rounded-xl border border-gv-border p-10 text-center shadow-sm">
                <HiOutlineCollection className="w-12 h-12 text-gv-accent mx-auto mb-3" />
                <h3 className="text-base font-bold text-gv-text">Select a crop problem</h3>
                <p className="text-sm text-gv-muted mt-1">Tap any item on the left to see the treatment, dosage for your land and stock availability.</p>
              </div>
            )}
            {catalogLoading && (
              <div className="bg-white rounded-xl border border-gv-border p-10 text-center shadow-sm">
                <div className="animate-spin rounded-full h-10 w-10 border-4 border-gv-primary border-t-transparent mx-auto mb-3" />
                <p className="text-sm font-semibold text-gv-text">Loading recommendation...</p>
              </div>
            )}
            {catalogResult && !catalogLoading && (
              <DiagnosisPanel
                vision={null}
                agronomy={catalogResult.agronomy}
                stockMatches={catalogResult.stock_matches}
                onStageSale={handleStageSaleFromMedicine}
                onAskAgent={(label) => {
                  setActiveTab('agent')
                  sendAgentMessage(`Give full spray schedule and stock options for ${label} on ${areaValue} ${areaUnit}.`)
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
