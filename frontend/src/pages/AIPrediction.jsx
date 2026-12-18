import { useState, useEffect, useRef } from 'react'
import api from '../services/api.js'
import toast from 'react-hot-toast'
import {
  HiOutlineLightningBolt,
  HiOutlineBeaker,
  HiOutlineDatabase,
  HiOutlineCamera,
  HiOutlinePaperAirplane,
  HiOutlineCheckCircle,
  HiOutlineXCircle,
  HiOutlineSparkles,
  HiOutlinePhotograph,
  HiOutlineCalculator,
  HiOutlineRefresh,
  HiOutlineExclamation,
  HiOutlineShieldCheck,
  HiOutlineChatAlt2,
  HiOutlineCollection,
  HiOutlineSearch,
  HiOutlineX,
  HiOutlinePlus,
} from 'react-icons/hi'

const LAND_UNITS = [
  { value: 'killa', label: 'Killa (1 Killa = 1 Acre)' },
  { value: 'acre', label: 'Acre (ایکڑ)' },
  { value: 'kanal', label: 'Kanal (8 Kanals = 1 Acre)' },
  { value: 'marla', label: 'Marla (160 Marlas = 1 Acre)' },
  { value: 'murabba', label: 'Murabba (25 Acres)' },
]

const QUICK_PROMPTS = [
  {
    label: 'Cotton Whitefly (5 Killas)',
    text: 'Cotton par whitefly (safed makhi) hai, 5 killay ke liye best medicine stock mein se batao aur dosage + total cost calculate karo',
  },
  {
    label: 'Wheat Yellow Rust (3 Acres)',
    text: 'Wheat crop has Yellow Rust on 3 acres. Which in-stock fungicide is best, why, and how many packs do I need?',
  },
  {
    label: "Today's Sales & Alerts",
    text: "Show today's sales summary, cash collected, stock value, and any low-stock or expiring items.",
  },
  {
    label: 'Customer Khata / Receivables',
    text: 'Check customer khata and tell me who owes money right now.',
  },
  {
    label: 'Stage Sale Bill (Confidor)',
    text: 'Make a cash sale invoice for 2 bottles of Confidor for Walk-in Customer.',
  },
]

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export default function AIPrediction() {
  const [activeTab, setActiveTab] = useState('agent') // 'agent' | 'scanner' | 'catalog'
  const [modelInfo, setModelInfo] = useState(null)
  const [loadingInfo, setLoadingInfo] = useState(true)
  const [seeding, setSeeding] = useState(false)

  // Shared land area selector
  const [areaValue, setAreaValue] = useState('1')
  const [areaUnit, setAreaUnit] = useState('killa')

  // ── TAB 1: AGENTIC CHAT STATE ───────────────────────────────────────────────
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Assalam-o-Alaikum! Main **Vehari Zarai Corp. AI Agronomist & Shop Manager** hoon.\n\nAap mujhe crop/leaf ki **photo upload** kar ke beemari pooch sakte hain, **killa / acre / kanal** ke hisaab se best in-stock pesticide aur dosage calculate karwa sakte hain, ya **sales, khata, stock aur bills** manage karwa sakte hain (English, Roman Urdu, ya Urdu mein).',
      timestamp: new Date().toISOString(),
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

  // ── TAB 2: VISUAL LEAF SCANNER STATE ────────────────────────────────────────
  const [scanPreview, setScanPreview] = useState('')
  const [scanBase64, setScanBase64] = useState('')
  const [scanLoading, setScanLoading] = useState(false)
  const [scanResult, setScanResult] = useState(null)
  const scanFileRef = useRef(null)

  // ── TAB 3: 144-CLASS EXPLORER STATE ─────────────────────────────────────────
  const [selectedCrop, setSelectedCrop] = useState('')
  const [selectedDisease, setSelectedDisease] = useState('')
  const [catalogSearch, setCatalogSearch] = useState('')
  const [catalogLoading, setCatalogLoading] = useState(false)
  const [catalogResult, setCatalogResult] = useState(null)

  const loadModelInfo = async () => {
    setLoadingInfo(true)
    try {
      const { data } = await api.get('/predict/model-info')
      setModelInfo(data)
    } catch {
      toast.error('AI service offline — make sure FastAPI ml-service is running on port 8000')
    } finally {
      setLoadingInfo(false)
    }
  }

  useEffect(() => {
    let active = true
    api
      .get('/predict/model-info')
      .then(({ data }) => {
        if (active) setModelInfo(data)
      })
      .catch(() => {
        if (active) toast.error('AI service offline — make sure FastAPI ml-service is running on port 8000')
      })
      .finally(() => {
        if (active) setLoadingInfo(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, chatLoading])

  const handleSeedStock = async () => {
    setSeeding(true)
    try {
      const { data } = await api.post('/predict/seed-agronomy-stock')
      toast.success(data.message || 'Sample agronomy stock seeded!')
      loadModelInfo()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to seed sample stock')
    } finally {
      setSeeding(false)
    }
  }

  // ── CHAT HANDLERS ───────────────────────────────────────────────────────────
  const handleChatFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const b64 = await fileToBase64(file)
      setChatImageFile(file)
      setChatImagePreview(b64)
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
      content: text || 'Please diagnose this crop image and recommend the best in-stock medicine.',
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
          dosage: data.dosage_calculation || null,
          pendingAction: data.pending_action || null,
          actionStatus: data.pending_action ? 'pending' : null,
          llmMode: data.llm_mode || 'agent',
          toolTraces: data.tool_traces || [],
        },
      ])
    } catch (err) {
      const errMsg = err.response?.data?.message || 'AI agent failed to respond. Check that FastAPI service is running.'
      toast.error(errMsg)
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId('err'),
          role: 'assistant',
          content: `❌ **Error:** ${errMsg}`,
        },
      ])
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
      toast.success(data.message || 'Action executed successfully!')
      const refText = data.sale?.invoiceNumber
        ? `Invoice **${data.sale.invoiceNumber}** created & stock updated!`
        : data.message || 'Database updated successfully.'

      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'confirmed', actionResultText: refText } : m))
      )
      loadModelInfo()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action execution failed')
    } finally {
      setExecutingActionId(null)
    }
  }

  const handleCancelPendingAction = (msgId) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'cancelled' } : m))
    )
    toast('Action cancelled — nothing was saved.')
  }

  const handleStageSaleFromMedicine = (med) => {
    if (!med?.product_name) return
    const qty = Math.max(1, Number(med.dosage?.packs_required || 1))
    setActiveTab('agent')
    sendAgentMessage(`Create a cash sale invoice for ${qty} ${med.unit || 'bottles'} of ${med.product_name} for Walk-in Customer.`)
  }

  // ── SCANNER HANDLERS ────────────────────────────────────────────────────────
  const runImageDiagnosis = async (b64, av = areaValue, au = areaUnit) => {
    if (!b64) return
    setScanLoading(true)
    try {
      const { data } = await api.post('/predict/diagnose', {
        imageBase64: b64,
        areaValue: Number(av) || 1,
        areaUnit: au,
      })
      setScanResult(data)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to diagnose image')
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
      toast.error('Failed to read image')
    }
  }

  // ── CATALOG EXPLORER HANDLERS ───────────────────────────────────────────────
  const runCatalogRecommend = async (crop, disease, av = areaValue, au = areaUnit) => {
    if (!crop || !disease) return
    setCatalogLoading(true)
    try {
      const { data } = await api.post('/predict', {
        crop,
        disease,
        areaValue: Number(av) || 1,
        areaUnit: au,
      })
      setCatalogResult(data)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not fetch recommendation')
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

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Hero & Model Status Header */}
      <div className="bg-gradient-to-r from-gv-primary via-gv-primary-light to-gv-accent rounded-2xl p-6 text-white shadow-lg shadow-gv-primary/15">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold backdrop-blur-sm">
                <HiOutlineSparkles className="w-4 h-4" />
                YOLOv11m ONNX Vision ({modelInfo?.num_classes || 144} Classes ·{' '}
                {modelInfo?.metrics?.top1_accuracy ? `${(modelInfo.metrics.top1_accuracy * 100).toFixed(1)}% Top-1` : '94.9% Top-1'})
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                  modelInfo?.gemini_configured
                    ? 'bg-emerald-400/25 text-white border border-white/25'
                    : 'bg-amber-400/25 text-amber-100 border border-amber-200/30'
                }`}
              >
                <HiOutlineLightningBolt className="w-3.5 h-3.5" />
                {modelInfo?.gemini_configured
                  ? `Brain: ${modelInfo?.gemini_model || 'gemini-3.5-flash-lite'} Active`
                  : 'Brain: Local Agronomy Engine'}
              </span>
              {!loadingInfo && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/20 text-xs font-semibold">
                  <HiOutlineDatabase className="w-3.5 h-3.5" />
                  Branch Stock: {modelInfo?.branch_inventory_count ?? 0} items ({modelInfo?.agronomy_ready_count ?? 0} AI-tagged)
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black mt-3 tracking-tight">
              GreenVault AI Agronomist & Shop Owner Agent
            </h1>
            <p className="text-white/80 text-sm mt-1">
              Upload crop/leaf photos for instant diagnosis, get in-stock pesticide recommendations with reasons, calculate exact killa/acre dosages, and manage shop sales & khata.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleSeedStock}
              disabled={seeding}
              className="px-4 py-2.5 rounded-xl bg-white text-gv-primary font-bold text-xs hover:bg-gv-bg transition flex items-center gap-1.5 shadow-sm disabled:opacity-60"
            >
              <HiOutlinePlus className="w-4 h-4" />
              {seeding ? 'Seeding Stock...' : 'Seed Sample Pesticides'}
            </button>
            <button
              onClick={loadModelInfo}
              className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 transition"
              title="Refresh model & stock status"
            >
              <HiOutlineRefresh className={`w-4 h-4 ${loadingInfo ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs + Land Area Bar */}
        <div className="mt-5 pt-4 border-t border-white/15 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'agent', icon: HiOutlineChatAlt2, label: 'AI Shop & Agronomy Agent' },
              { id: 'scanner', icon: HiOutlineCamera, label: 'Leaf Photo Scanner & Dosage' },
              { id: 'catalog', icon: HiOutlineCollection, label: '144 Diseases & Crops Explorer' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
                  activeTab === t.id
                    ? 'bg-white text-gv-primary shadow-md'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <t.icon className="w-4 h-4" />
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 bg-black/20 px-3 py-1.5 rounded-xl border border-white/15">
            <HiOutlineCalculator className="w-4 h-4 text-emerald-200 flex-shrink-0" />
            <span className="text-xs font-semibold text-white/85 whitespace-nowrap">Default Land:</span>
            <input
              type="number"
              min="0.1"
              step="0.5"
              value={areaValue}
              onChange={(e) => setAreaValue(e.target.value)}
              className="w-16 px-2 py-1 rounded-lg bg-white text-gv-text text-xs font-bold text-center focus:outline-none"
            />
            <select
              value={areaUnit}
              onChange={(e) => setAreaUnit(e.target.value)}
              className="px-2 py-1 rounded-lg bg-white text-gv-text text-xs font-bold focus:outline-none"
            >
              {LAND_UNITS.map((u) => (
                <option key={u.value} value={u.value}>{u.value.toUpperCase()}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          TAB 1: AGENTIC SHOP OWNER + AGRONOMIST CHAT
         ════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'agent' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Quick Prompts Sidebar */}
          <div className="lg:col-span-1 space-y-4">
            <div className="bg-white rounded-2xl border border-gv-border p-4 shadow-sm space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-gv-primary flex items-center gap-1.5">
                <HiOutlineSparkles className="w-4 h-4 text-gv-accent" />
                Quick Agent Tasks
              </h3>
              <div className="space-y-2">
                {QUICK_PROMPTS.map((qp, idx) => (
                  <button
                    key={idx}
                    onClick={() => sendAgentMessage(qp.text)}
                    disabled={chatLoading}
                    className="w-full text-left px-3 py-2.5 rounded-xl border border-gv-border bg-gv-bg/40 hover:bg-gv-accent/10 hover:border-gv-accent/40 text-xs font-semibold text-gv-text transition disabled:opacity-50"
                  >
                    {qp.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gv-border p-4 shadow-sm space-y-2 text-xs text-gv-muted">
              <p className="font-bold text-gv-text flex items-center gap-1.5">
                <HiOutlineShieldCheck className="w-4 h-4 text-gv-accent" />
                Safe Shop Operations
              </p>
              <p>
                Write actions (creating sale bills, collecting khata payments, updating prices or stock) always pause for your <strong>Confirm & Execute</strong> approval before touching the database.
              </p>
            </div>
          </div>

          {/* Chat Thread + Composer */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-gv-border shadow-sm flex flex-col h-[72vh] min-h-[540px] overflow-hidden">
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-gv-bg/25">
              {messages.map((m) => (
                <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-sm ${
                      m.role === 'user'
                        ? 'bg-gv-primary text-white rounded-br-sm'
                        : 'bg-white border border-gv-border text-gv-text rounded-bl-sm'
                    }`}
                  >
                    {m.image && (
                      <img
                        src={m.image}
                        alt="Uploaded crop"
                        className="max-h-48 rounded-xl mb-2.5 border border-white/20 object-cover"
                      />
                    )}

                    <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>

                    {m.llmMode && (
                      <div className="mt-2 pt-2 border-t border-gv-border/60 flex flex-wrap items-center gap-2 text-[10px] text-gv-muted">
                        <span className="px-2 py-0.5 rounded-full bg-gv-bg font-semibold">{m.llmMode}</span>
                        {m.toolTraces?.length > 0 && (
                          <span>Tools: {m.toolTraces.join(' → ')}</span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Structured Vision Diagnosis Card */}
                  {m.diagnosis?.vision?.top_prediction && (
                    <div className="mt-2.5 max-w-[92%] sm:max-w-[85%] w-full bg-white rounded-2xl border border-gv-border p-4 shadow-sm space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-gv-muted">ONNX Vision Diagnosis</p>
                          <h4 className="text-base font-black text-gv-primary">
                            {m.diagnosis.vision.top_prediction.display_name}
                          </h4>
                        </div>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold ${
                            m.diagnosis.vision.top_prediction.is_healthy
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {m.diagnosis.vision.top_prediction.confidence_pct}% Confidence
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {m.diagnosis.vision.top_predictions.slice(0, 3).map((pred) => (
                          <div key={pred.class_id} className="bg-gv-bg/50 rounded-xl p-2.5 text-xs">
                            <div className="flex justify-between font-bold text-gv-text mb-1">
                              <span className="truncate">{pred.condition}</span>
                              <span>{pred.confidence_pct}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-gv-border rounded-full overflow-hidden">
                              <div className="h-full bg-gv-accent rounded-full" style={{ width: `${pred.confidence_pct}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Structured Recommended In-Stock Medicines Card */}
                  {m.recommendations?.in_stock_alternatives?.length > 0 && (
                    <div className="mt-2.5 max-w-[92%] sm:max-w-[85%] w-full bg-white rounded-2xl border border-emerald-200 p-4 shadow-sm space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                          <HiOutlineBeaker className="w-4 h-4" />
                          Available In-Stock Medicines & Dosage
                        </h4>
                        <span className="text-[11px] font-semibold text-gv-muted">
                          {m.recommendations.in_stock_alternatives.length} match(es) in branch
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {m.recommendations.in_stock_alternatives.slice(0, 4).map((med, i) => (
                          <div
                            key={med.inventory_id || i}
                            className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                              i === 0 ? 'border-gv-accent bg-gv-accent/5' : 'border-gv-border bg-gv-bg/30'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="text-[10px] font-bold text-gv-accent uppercase">{med.company_name}</span>
                                <h5 className="font-bold text-sm text-gv-text">{med.product_name}</h5>
                                <p className="text-[11px] text-gv-muted">{med.active_ingredient}</p>
                              </div>
                              {i === 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-gv-accent text-white text-[10px] font-bold">
                                  BEST MATCH
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-1.5 bg-white rounded-lg p-2 border border-gv-border/60">
                              <div>
                                <span className="text-gv-muted block text-[10px]">Stock Available</span>
                                <span className="font-bold text-gv-text">{med.quantity_in_stock} {med.unit} ({med.packaging_size})</span>
                              </div>
                              <div>
                                <span className="text-gv-muted block text-[10px]">Price / Pack</span>
                                <span className="font-bold text-gv-primary">₨{Number(med.sale_price_per_unit).toLocaleString()}</span>
                              </div>
                              <div>
                                <span className="text-gv-muted block text-[10px]">Needed ({med.dosage.input_area_value} {med.dosage.input_area_unit})</span>
                                <span className="font-bold text-gv-text">
                                  {med.dosage.packs_required} {med.unit} ({med.dosage.total_dose_display})
                                </span>
                              </div>
                              <div>
                                <span className="text-gv-muted block text-[10px]">Est. Bill</span>
                                <span className="font-black text-emerald-700">₨{Number(med.dosage.total_estimated_cost_pkr).toLocaleString()}</span>
                              </div>
                            </div>

                            <p className="text-[11px] text-gv-text/90">
                              <strong>Why:</strong> {med.why_best}
                            </p>

                            <button
                              onClick={() => handleStageSaleFromMedicine(med)}
                              className="w-full py-2 rounded-lg bg-gv-primary text-white font-bold text-xs hover:bg-gv-primary-dark transition"
                            >
                              Stage Sale Invoice ({med.dosage.packs_required} {med.unit})
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* General Chemical & Agronomy Prescription Card (shown whether branch stock is present or empty) */}
                  {m.recommendations?.general_prescription && (
                    <div className="mt-2.5 max-w-[92%] sm:max-w-[85%] w-full bg-white rounded-2xl border border-teal-200 p-4 shadow-sm space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-teal-800 flex items-center gap-1.5">
                          <HiOutlineSparkles className="w-4 h-4 text-teal-600" />
                          Agronomy & Chemical Prescription ({m.recommendations.general_prescription.crop} — {m.recommendations.general_prescription.condition})
                        </h4>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            m.recommendations.has_live_stock_match
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {m.recommendations.has_live_stock_match ? 'In-Stock + General Guide' : 'Out of Stock — General Prescription'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-teal-50/50 rounded-xl p-3 border border-teal-100">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-gv-muted block">Recommended Active Chemicals</span>
                          <span className="font-bold text-gv-text">
                            {(m.recommendations.general_prescription.recommended_active_ingredients || []).join(', ')}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-gv-muted block">Market Formulations (PK)</span>
                          <span className="font-semibold text-gv-text">
                            {(m.recommendations.general_prescription.market_reference_brands_pk || []).join(', ')}
                          </span>
                        </div>
                        {m.recommendations.general_prescription.reference_dosage_for_land && (
                          <div className="sm:col-span-2 pt-1 border-t border-teal-100">
                            <span className="text-[10px] font-bold uppercase text-gv-muted block">
                              Standard Reference Dose ({m.recommendations.general_prescription.reference_dosage_for_land.input_area_value}{' '}
                              {m.recommendations.general_prescription.reference_dosage_for_land.input_area_unit})
                            </span>
                            <span className="font-bold text-teal-900">
                              {m.recommendations.general_prescription.reference_dosage_for_land.total_chemical_needed} of{' '}
                              {m.recommendations.general_prescription.reference_dosage_for_land.primary_chemical} (
                              {m.recommendations.general_prescription.reference_dosage_for_land.dose_per_acre}) in{' '}
                              {m.recommendations.general_prescription.reference_dosage_for_land.water_liters_required}L water
                            </span>
                          </div>
                        )}
                      </div>

                      {m.recommendations.general_prescription.application_and_cultural_care && (
                        <p className="text-[11px] text-gv-text leading-relaxed">
                          <strong>Field & Spray Prescription:</strong> {m.recommendations.general_prescription.application_and_cultural_care}
                        </p>
                      )}
                      {m.recommendations.general_prescription.safety_and_phi && (
                        <p className="text-[11px] text-amber-800 leading-relaxed">
                          <strong>Safety / Pre-Harvest:</strong> {m.recommendations.general_prescription.safety_and_phi}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Standalone Dosage Card if dosage_calculation exists without recommendations list */}
                  {m.dosage && !m.recommendations?.in_stock_alternatives?.length && (
                    <div className="mt-2.5 max-w-[92%] sm:max-w-[85%] w-full bg-white rounded-2xl border border-gv-border p-4 shadow-sm text-xs">
                      <p className="font-bold text-gv-primary mb-1">Deterministic Dosage Calculation</p>
                      <p className="text-gv-text">{m.dosage.step_by_step_formula}</p>
                    </div>
                  )}

                  {/* Human-in-the-Loop (HITL) Confirmation Card */}
                  {m.pendingAction && (
                    <div className="mt-2.5 max-w-[92%] sm:max-w-[85%] w-full bg-amber-50 rounded-2xl border-2 border-amber-300 p-4 shadow-sm space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-black uppercase tracking-wider text-amber-700">
                            Shop Owner Confirmation Required
                          </span>
                          <h4 className="text-base font-black text-gv-text">{m.pendingAction.title}</h4>
                          <p className="text-xs text-gv-muted">{m.pendingAction.description}</p>
                        </div>
                        {m.actionStatus === 'confirmed' && (
                          <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center gap-1">
                            <HiOutlineCheckCircle className="w-4 h-4" /> Confirmed
                          </span>
                        )}
                        {m.actionStatus === 'cancelled' && (
                          <span className="px-3 py-1 rounded-full bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1">
                            <HiOutlineXCircle className="w-4 h-4" /> Cancelled
                          </span>
                        )}
                      </div>

                      <div className="bg-white rounded-xl border border-amber-200 divide-y divide-gv-border/60 text-xs">
                        {(m.pendingAction.summary || []).map((row, idx) => (
                          <div key={idx} className="flex justify-between px-3 py-2">
                            <span className="text-gv-muted font-medium">{row.label}</span>
                            <span className="font-bold text-gv-text">{row.value}</span>
                          </div>
                        ))}
                      </div>

                      {m.actionStatus === 'pending' && (
                        <div className="flex items-center gap-2.5">
                          <button
                            onClick={() => handleConfirmPendingAction(m.id, m.pendingAction)}
                            disabled={executingActionId === m.id}
                            className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition disabled:opacity-60"
                          >
                            <HiOutlineCheckCircle className="w-4 h-4" />
                            {executingActionId === m.id ? 'Executing...' : 'Confirm & Execute'}
                          </button>
                          <button
                            onClick={() => handleCancelPendingAction(m.id)}
                            disabled={executingActionId === m.id}
                            className="px-4 py-2.5 rounded-xl border border-gv-border bg-white hover:bg-red-50 text-red-600 font-bold text-xs transition"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {m.actionStatus === 'confirmed' && m.actionResultText && (
                        <p className="text-xs font-bold text-emerald-700">✅ {m.actionResultText}</p>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {chatLoading && (
                <div className="flex items-center gap-3 text-xs text-gv-muted bg-white border border-gv-border rounded-2xl px-4 py-3 w-fit">
                  <div className="w-4 h-4 border-2 border-gv-primary border-t-transparent rounded-full animate-spin" />
                  Thinking & checking live branch inventory...
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Composer */}
            <div className="p-3 sm:p-4 border-t border-gv-border bg-white space-y-2.5">
              {chatImagePreview && (
                <div className="flex items-center gap-3 bg-gv-bg/70 px-3 py-2 rounded-xl border border-gv-border w-fit">
                  <img src={chatImagePreview} alt="Preview" className="w-12 h-12 rounded-lg object-cover" />
                  <div className="text-xs">
                    <p className="font-bold text-gv-text truncate max-w-[180px]">{chatImageFile?.name || 'Crop Photo Attached'}</p>
                    <p className="text-gv-muted">Will be scanned by YOLOv11m ONNX</p>
                  </div>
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
                <input
                  ref={chatFileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleChatFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => chatFileRef.current?.click()}
                  className="p-3 rounded-xl border border-gv-border bg-gv-bg/50 hover:bg-gv-accent/10 text-gv-primary transition"
                  title="Attach crop / leaf photo"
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
                  placeholder="Ask in English, Roman Urdu, or Urdu (e.g. 'Is pattay ko kya masla hai? 4 killay ki dawai batao')..."
                  className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent"
                />
                <button
                  type="button"
                  onClick={() => sendAgentMessage()}
                  disabled={chatLoading || (!chatInput.trim() && !chatImagePreview)}
                  className="px-5 py-3 rounded-xl bg-gv-primary text-white font-bold text-sm hover:bg-gv-primary-dark disabled:opacity-50 transition flex items-center gap-2"
                >
                  <HiOutlinePaperAirplane className="w-4 h-4 rotate-90" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          TAB 2: VISUAL LEAF PHOTO SCANNER & KILLA/ACRE CALCULATOR
         ════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'scanner' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white rounded-2xl border border-gv-border p-6 shadow-sm space-y-5">
              <div>
                <h2 className="text-lg font-bold text-gv-text">Upload Crop / Leaf Photo</h2>
                <p className="text-xs text-gv-muted mt-0.5">
                  Analyzed locally on CPU by your custom 144-class YOLOv11m ONNX model
                </p>
              </div>

              <input
                ref={scanFileRef}
                type="file"
                accept="image/*"
                onChange={handleScannerFile}
                className="hidden"
              />

              <div
                onClick={() => scanFileRef.current?.click()}
                className="border-2 border-dashed border-gv-border hover:border-gv-accent rounded-2xl p-6 text-center cursor-pointer bg-gv-bg/30 hover:bg-gv-accent/5 transition"
              >
                {scanPreview ? (
                  <img src={scanPreview} alt="Crop preview" className="max-h-60 mx-auto rounded-xl object-contain" />
                ) : (
                  <div className="py-8 space-y-2">
                    <HiOutlineCamera className="w-12 h-12 text-gv-accent mx-auto" />
                    <p className="text-sm font-bold text-gv-text">Click to Upload Leaf / Pest Image</p>
                    <p className="text-xs text-gv-muted">Supports JPG, PNG, WEBP up to 10 MB</p>
                  </div>
                )}
              </div>

              <div className="bg-gv-bg/50 rounded-xl p-4 space-y-3 border border-gv-border overflow-hidden">
                <label className="block text-xs font-bold text-gv-text">Farm Land Area for Dosage Math</label>
                <div className="grid grid-cols-1 sm:grid-cols-[96px_minmax(0,1fr)] gap-2">
                  <input
                    type="number"
                    min="0.1"
                    step="0.5"
                    value={areaValue}
                    onChange={(e) => setAreaValue(e.target.value)}
                    className="w-full min-w-0 px-3 py-2.5 rounded-xl border border-gv-border bg-white text-sm font-bold focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent"
                  />
                  <select
                    value={areaUnit}
                    onChange={(e) => setAreaUnit(e.target.value)}
                    className="w-full min-w-0 truncate px-3 py-2.5 rounded-xl border border-gv-border bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent"
                  >
                    {LAND_UNITS.map((u) => (
                      <option key={u.value} value={u.value}>{u.label}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={!scanBase64 || scanLoading}
                  onClick={() => runImageDiagnosis(scanBase64, areaValue, areaUnit)}
                  className="w-full py-3 rounded-xl bg-gv-primary text-white font-bold text-sm hover:bg-gv-primary-dark disabled:opacity-50 transition"
                >
                  {scanLoading ? 'Scanning with ONNX...' : 'Scan & Recalculate Dosage'}
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-3 space-y-6">
            {!scanResult && !scanLoading && (
              <div className="bg-white rounded-2xl border border-gv-border p-12 text-center shadow-sm">
                <HiOutlinePhotograph className="w-14 h-14 text-gv-accent mx-auto mb-3" />
                <h3 className="text-lg font-bold text-gv-text">Ready to Diagnose Crop Health</h3>
                <p className="text-sm text-gv-muted mt-1 max-w-md mx-auto">
                  Upload a leaf, stem, or pest photo to see the detected problem, Urdu/English treatment guide, and exact bottles needed from your branch inventory.
                </p>
              </div>
            )}

            {scanLoading && (
              <div className="bg-white rounded-2xl border border-gv-border p-12 text-center shadow-sm">
                <div className="animate-spin rounded-full h-12 w-12 border-4 border-gv-primary border-t-transparent mx-auto mb-4" />
                <p className="text-sm font-semibold text-gv-text">Running YOLOv11m ONNX Vision & matching live branch stock...</p>
              </div>
            )}

            {scanResult && !scanLoading && (
              <DiagnosisResultsPanel
                vision={scanResult.vision}
                agronomy={scanResult.agronomy}
                stockMatches={scanResult.stock_matches}
                onStageSale={handleStageSaleFromMedicine}
                onAskAgent={(label) => {
                  setActiveTab('agent')
                  sendAgentMessage(`Explain ${label} in detail for ${areaValue} ${areaUnit} and recommend best treatment from stock.`)
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          TAB 3: ALL 25 CROPS & 144 DISEASES EXPLORER
         ════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'catalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-gv-border p-5 shadow-sm space-y-4 h-fit">
            <h2 className="text-base font-bold text-gv-text">Browse 25 Crops & 144 Classes</h2>
            <select
              value={selectedCrop}
              onChange={(e) => {
                setSelectedCrop(e.target.value)
                setSelectedDisease('')
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gv-border bg-gv-bg/30 text-sm font-semibold"
            >
              <option value="">All 25 Crops ({modelInfo?.num_classes || 144} classes)</option>
              {cropNames.map((c) => (
                <option key={c} value={c}>
                  {c} ({modelInfo.crops[c].length} classes)
                </option>
              ))}
            </select>

            <div className="relative">
              <HiOutlineSearch className="w-4 h-4 text-gv-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Search disease or pest..."
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-gv-border bg-gv-bg/30 text-sm"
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
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between transition ${
                      isSelected
                        ? 'bg-gv-primary text-white border-gv-primary'
                        : 'bg-gv-bg/30 border-gv-border text-gv-text hover:bg-gv-accent/10'
                    }`}
                  >
                    <span>{entry.display_name}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full ${
                        entry.is_healthy
                          ? 'bg-emerald-100 text-emerald-700'
                          : isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {entry.is_healthy ? 'Healthy' : 'Issue'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="lg:col-span-3">
            {!catalogResult && !catalogLoading && (
              <div className="bg-white rounded-2xl border border-gv-border p-12 text-center shadow-sm">
                <HiOutlineCollection className="w-12 h-12 text-gv-accent mx-auto mb-3" />
                <h3 className="text-lg font-bold text-gv-text">Select Any Crop & Condition</h3>
                <p className="text-sm text-gv-muted mt-1">
                  Click any of the 144 supported classes on the left to inspect its treatment guide, Urdu summary, active ingredients, and live branch stock availability.
                </p>
              </div>
            )}
            {catalogLoading && (
              <div className="bg-white rounded-2xl border border-gv-border p-12 text-center shadow-sm">
                <div className="animate-spin rounded-full h-10 w-10 border-4 border-gv-primary border-t-transparent mx-auto mb-3" />
                <p className="text-sm font-semibold text-gv-text">Loading agronomy recommendation & matching stock...</p>
              </div>
            )}
            {catalogResult && !catalogLoading && (
              <DiagnosisResultsPanel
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

function DiagnosisResultsPanel({ vision, agronomy, stockMatches, onStageSale, onAskAgent }) {
  const best = stockMatches?.best_in_stock
  const alternatives = stockMatches?.in_stock_alternatives || []
  const topPred = vision?.top_prediction

  return (
    <div className="space-y-5">
      {/* Main Agronomy Diagnosis Banner */}
      <div className="bg-white rounded-2xl border border-gv-border shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-gv-primary to-gv-accent p-6 text-white">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <p className="text-xs uppercase font-bold text-white/75 tracking-wider">
                {agronomy?.category || 'Agronomic Diagnosis'}
              </p>
              <h2 className="text-2xl font-black mt-0.5">
                {topPred?.display_name || agronomy?.display_name}
              </h2>
            </div>
            {topPred && (
              <span className="px-3.5 py-1.5 rounded-full bg-white/20 text-white text-xs font-black">
                {topPred.confidence_pct}% Confidence
              </span>
            )}
          </div>

          {vision?.top_predictions?.length > 1 && (
            <div className="mt-4 space-y-1.5">
              {vision.top_predictions.slice(0, 3).map((p) => (
                <div key={p.class_id} className="flex items-center gap-3 text-xs">
                  <span className="w-48 truncate text-white/90 font-medium">{p.display_name}</span>
                  <div className="flex-1 bg-white/20 rounded-full h-2">
                    <div className="bg-white rounded-full h-2" style={{ width: `${p.confidence_pct}%` }} />
                  </div>
                  <span className="w-14 text-right font-bold">{p.confidence_pct}%</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 space-y-4 text-sm">
          {vision?.low_confidence && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <HiOutlineExclamation className="w-4 h-4 text-amber-600" />
                Low Confidence Warning — Double-Check With Farmer:
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {vision.clarifying_questions.map((q, idx) => (
                  <li key={idx}>{q}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-gv-bg/50 rounded-xl p-4">
              <p className="text-[10px] font-bold uppercase text-gv-muted mb-1">Problem & Symptoms</p>
              <p className="text-xs text-gv-text leading-relaxed">{agronomy?.problem_summary}</p>
              <p className="text-xs text-gv-muted mt-2"><strong>Signs:</strong> {agronomy?.symptoms}</p>
            </div>
            <div className="bg-emerald-50/70 rounded-xl p-4 border border-emerald-100">
              <p className="text-[10px] font-bold uppercase text-emerald-700 mb-1">Roman Urdu Explanation</p>
              <p className="text-xs text-gv-text leading-relaxed">{agronomy?.urdu_summary}</p>
              <p className="text-xs text-emerald-800 mt-2">
                <strong>Why This Chemical Works:</strong> {agronomy?.why_recommended}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-gv-bg/40 rounded-xl p-3">
              <span className="text-[10px] font-bold text-gv-muted uppercase block">Target Chemicals</span>
              <span className="font-bold text-gv-text">{(agronomy?.recommended_active_ingredients || []).join(', ')}</span>
            </div>
            <div className="bg-gv-bg/40 rounded-xl p-3">
              <span className="text-[10px] font-bold text-gv-muted uppercase block">Application Method</span>
              <span className="font-semibold text-gv-text">{agronomy?.application_method}</span>
            </div>
            <div className="bg-gv-bg/40 rounded-xl p-3">
              <span className="text-[10px] font-bold text-gv-muted uppercase block">Safety Precautions</span>
              <span className="font-semibold text-gv-text">{agronomy?.safety_precautions}</span>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={() => onAskAgent(agronomy?.display_name)}
              className="px-4 py-2 rounded-xl border border-gv-accent/40 text-gv-primary hover:bg-gv-accent/10 text-xs font-bold flex items-center gap-1.5"
            >
              <HiOutlineChatAlt2 className="w-4 h-4" />
              Ask AI Agent Follow-Up Questions
            </button>
          </div>
        </div>
      </div>

      {/* Live Branch Stock Matches + Deterministic Dosage */}
      <div className="bg-white rounded-2xl border border-gv-border p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-base font-bold text-gv-text flex items-center gap-2">
            <HiOutlineDatabase className="w-5 h-5 text-gv-accent" />
            Live Branch Stock Recommendations ({alternatives.length})
          </h3>
          {best && (
            <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold">
              Best Pick: {best.product_name}
            </span>
          )}
        </div>

        {alternatives.length === 0 ? (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-xs text-amber-900 space-y-2">
            <p className="font-bold">No matching in-stock pesticide found in this branch yet.</p>
            <p>
              Recommended active ingredients: <strong>{(agronomy?.recommended_active_ingredients || []).join(', ')}</strong>{' '}
              (e.g. {(agronomy?.recommended_brands_pk || []).join(', ')}).
            </p>
            <p>
              Click <strong>Seed Sample Pesticides</strong> in the top header or tag your existing Inventory items with Active Ingredient & Target Issues.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {alternatives.map((med, idx) => (
              <div
                key={med.inventory_id || idx}
                className={`rounded-xl border p-4 space-y-3 text-xs ${
                  idx === 0 ? 'border-gv-accent bg-gv-accent/5' : 'border-gv-border bg-gv-bg/30'
                }`}
              >
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <p className="text-[10px] font-bold text-gv-accent uppercase">{med.company_name}</p>
                    <h4 className="font-bold text-base text-gv-text">{med.product_name}</h4>
                    <p className="text-gv-muted">{med.active_ingredient}</p>
                  </div>
                  {idx === 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-gv-accent text-white text-[10px] font-bold">
                      RECOMMENDED
                    </span>
                  )}
                </div>

                <div className="bg-white rounded-xl border border-gv-border/70 p-3 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-gv-muted">In Stock:</span>
                    <span className="font-bold text-gv-text">{med.quantity_in_stock} {med.unit} ({med.packaging_size})</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gv-muted">Land Area:</span>
                    <span className="font-bold text-gv-text">{med.dosage.input_area_value} {med.dosage.input_area_unit} ({med.dosage.area_in_acres} acres)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gv-muted">Total Dose & Water:</span>
                    <span className="font-bold text-gv-text">{med.dosage.total_dose_display} · {med.dosage.water_liters_required}L</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gv-muted">Packs Required:</span>
                    <span className="font-black text-gv-primary">{med.dosage.packs_required} {med.unit}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-gv-border/60">
                    <span className="text-gv-muted font-bold">Estimated Bill:</span>
                    <span className="font-black text-emerald-700 text-sm">₨{Number(med.dosage.total_estimated_cost_pkr).toLocaleString()}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1">
                  {(med.recommendation_reasons || []).map((r, ri) => (
                    <span key={ri} className="px-2 py-0.5 rounded-md bg-emerald-100/80 text-emerald-800 text-[10px] font-semibold">
                      {r}
                    </span>
                  ))}
                </div>

                <button
                  onClick={() => onStageSale(med)}
                  className="w-full py-2.5 rounded-xl bg-gv-primary hover:bg-gv-primary-dark text-white font-bold text-xs transition"
                >
                  Create Sale Invoice ({med.dosage.packs_required} {med.unit})
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
