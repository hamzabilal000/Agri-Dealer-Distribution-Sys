import { useState, useEffect, useRef } from 'react'
import api from '../services/api.js'
import toast from 'react-hot-toast'
import { HiOutlineLightningBolt, HiOutlineBeaker, HiOutlineCurrencyDollar, HiOutlineTag, HiOutlineDatabase } from 'react-icons/hi'

const CROP_OPTIONS = [
  { value: 'Chili', label: 'Chili (Mirch / مرچ)' },
  { value: 'Cotton', label: 'Cotton (Kapas / کپاس)' },
  { value: 'Rice', label: 'Rice (Chawal / چاول)' },
  { value: 'Wheat', label: 'Wheat (Gandum / گندم)' },
]

const DISEASE_OPTIONS = [
  { value: 'Aphid', label: 'Aphid (Tela / تیلا)' },
  { value: 'Blast', label: 'Blast (Jhulsa / جھلسا)' },
  { value: 'Jassid', label: 'Jassid (Hara Tela / ہرا تیلا)' },
  { value: 'Mite', label: 'Mite (Chichri / چچڑی)' },
  { value: 'Pink Bollworm', label: 'Pink Bollworm (Gulabi Sundi / گلابی سنڈی)' },
  { value: 'Rust', label: 'Rust (Zung / زنگ)' },
  { value: 'Stem Borer', label: 'Stem Borer (Tana Chhedak / تنا چھیدک)' },
  { value: 'Weeds', label: 'Weeds (Jari Booti / جڑی بوٹی)' },
  { value: 'Whitefly', label: 'Whitefly (Safed Makhi / سفید مکھی)' },
]

export default function AIPrediction() {
  const [crop, setCrop] = useState('')
  const [disease, setDisease] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  // Ref to track if auto-predict should fire
  const autoPredictRef = useRef(false)

  // Auto-predict when both dropdowns are selected
  useEffect(() => {
    if (crop && disease && autoPredictRef.current) {
      runPrediction(crop, disease)
    }
    // After the first render, enable auto-predict
    if (crop || disease) autoPredictRef.current = true
  }, [crop, disease])

  const runPrediction = async (cropVal, diseaseVal) => {
    setLoading(true)
    setResult(null)
    try {
      const { data } = await api.post('/predict', { crop: cropVal, disease: diseaseVal })
      if (data.success) setResult(data)
      else toast.error(data.message || 'No prediction')
    } catch (err) {
      toast.error(err.response?.data?.message || 'ML service unavailable. Make sure Python service is running on port 8000.')
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!crop || !disease) return toast.error('Select both crop and disease')
    runPrediction(crop, disease)
  }

  const handleCropChange = (val) => {
    setCrop(val)
  }

  const handleDiseaseChange = (val) => {
    setDisease(val)
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-black text-gv-text flex items-center gap-3">
          <HiOutlineLightningBolt className="w-7 h-7 text-gv-accent" />
          GreenVault AI Recommendation
        </h1>
        <p className="text-sm text-gv-muted mt-1">Get AI-powered product recommendations for crop diseases</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        {/* Input Panel */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-2xl border border-gv-border shadow-sm p-6">
            <h2 className="text-lg font-bold text-gv-text mb-1">Predict Product</h2>
            <p className="text-xs text-gv-muted mb-6">Select crop & disease from dropdowns — prediction runs automatically</p>
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Crop Dropdown */}
              <div>
                <label className="block text-xs font-semibold text-gv-text mb-2">🌾 Select Crop</label>
                <select
                  value={crop}
                  onChange={(e) => handleCropChange(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent appearance-none cursor-pointer font-medium"
                >
                  <option value="">-- Select a Crop --</option>
                  {CROP_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              {/* Disease Dropdown */}
              <div>
                <label className="block text-xs font-semibold text-gv-text mb-2">🦠 Select Disease / Pest</label>
                <select
                  value={disease}
                  onChange={(e) => handleDiseaseChange(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent appearance-none cursor-pointer font-medium"
                >
                  <option value="">-- Select a Disease / Pest --</option>
                  {DISEASE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              {/* Selected Summary */}
              {(crop || disease) && (
                <div className="bg-gv-bg/60 rounded-xl p-3 flex items-center gap-2 text-sm">
                  <span className="font-bold text-gv-primary">{crop || '...'}</span>
                  <span className="text-gv-muted">+</span>
                  <span className="font-bold text-gv-primary">{disease || '...'}</span>
                  {crop && disease && <span className="ml-auto text-[10px] font-semibold text-gv-accent">Auto-predicting ✓</span>}
                </div>
              )}

              {/* Manual Submit Button */}
              <button type="submit" disabled={loading || !crop || !disease} className="w-full py-3.5 rounded-xl bg-gv-primary text-white font-bold text-sm hover:bg-gv-primary-dark disabled:opacity-60 transition-all flex items-center justify-center gap-2 shadow-lg shadow-gv-primary/20">
                {loading ? (
                  <><div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Analyzing...</>
                ) : (
                  <><HiOutlineLightningBolt className="w-5 h-5" /> Get Recommendation</>
                )}
              </button>
            </form>

            {/* Quick Select */}
            <div className="mt-6 pt-5 border-t border-gv-border">
              <p className="text-xs font-semibold text-gv-muted mb-3">Quick Select:</p>
              <div className="flex flex-wrap gap-2">
                {[
                  ['Wheat', 'Rust'],
                  ['Cotton', 'Whitefly'],
                  ['Rice', 'Blast'],
                  ['Chili', 'Aphid'],
                  ['Cotton', 'Pink Bollworm'],
                ].map(([c, d]) => (
                  <button
                    key={c + d}
                    onClick={() => { setCrop(c); setDisease(d) }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                      crop === c && disease === d
                        ? 'bg-gv-accent/15 border-gv-accent/40 text-gv-primary'
                        : 'bg-gv-bg border-gv-border text-gv-text hover:bg-gv-accent/10 hover:border-gv-accent/30'
                    }`}
                  >
                    {c} + {d}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Results Panel */}
        <div className="lg:col-span-3">
          {!result && !loading && (
            <div className="bg-white rounded-2xl border border-gv-border shadow-sm p-12 text-center">
              <div className="w-20 h-20 rounded-full bg-gv-bg mx-auto flex items-center justify-center mb-4">
                <HiOutlineLightningBolt className="w-10 h-10 text-gv-accent" />
              </div>
              <h3 className="text-lg font-bold text-gv-text">Ready to Predict</h3>
              <p className="text-sm text-gv-muted mt-2 max-w-sm mx-auto">Select a crop and disease from the dropdowns to get AI-powered product recommendations automatically.</p>
            </div>
          )}

          {loading && (
            <div className="bg-white rounded-2xl border border-gv-border shadow-sm p-12 text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-4 border-gv-primary border-t-transparent mx-auto mb-4" />
              <p className="text-sm font-semibold text-gv-text">Analyzing with ML model...</p>
            </div>
          )}

          {result && (
            <div className="space-y-6">
              {/* Main Recommendation */}
              <div className="bg-white rounded-2xl border border-gv-border shadow-sm overflow-hidden">
                <div className="bg-gradient-to-r from-gv-primary to-gv-accent p-6">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center">
                      <HiOutlineLightningBolt className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <p className="text-white/70 text-xs font-semibold uppercase">AI Recommendation</p>
                      <h2 className="text-2xl font-black text-white">{result.prediction?.product_name}</h2>
                    </div>
                  </div>
                  {result.prediction?.confidence && (
                    <div className="mt-3 flex items-center gap-2">
                      <div className="flex-1 bg-white/20 rounded-full h-2">
                        <div className="bg-white rounded-full h-2 transition-all" style={{ width: `${result.prediction.confidence * 100}%` }} />
                      </div>
                      <span className="text-white/90 text-xs font-bold">{(result.prediction.confidence * 100).toFixed(1)}%</span>
                    </div>
                  )}
                </div>

                {result.product && (
                  <div className="p-6 grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {[
                      { icon: HiOutlineTag, label: 'Category', value: result.product.category },
                      { icon: HiOutlineBeaker, label: 'Active Ingredient', value: result.product.active_ingredient },
                      { icon: HiOutlineCurrencyDollar, label: 'Avg Price', value: result.product.avg_price_pkr ? `₨${result.product.avg_price_pkr}` : 'N/A' },
                      { icon: HiOutlineDatabase, label: 'Stock', value: result.product.stock_status },
                      { icon: HiOutlineTag, label: 'Company', value: result.product.company },
                      { icon: HiOutlineTag, label: 'Target', value: `${result.normalized?.crop} / ${result.normalized?.disease}` },
                    ].map((info, i) => (
                      <div key={i} className="bg-gv-bg/50 rounded-xl p-4">
                        <div className="flex items-center gap-2 mb-1">
                          <info.icon className="w-4 h-4 text-gv-accent" />
                          <span className="text-[10px] font-bold text-gv-muted uppercase">{info.label}</span>
                        </div>
                        <p className="text-sm font-bold text-gv-text break-words">{info.value || 'N/A'}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* All Products */}
              {result.products?.length > 0 && (
                <div className="bg-white rounded-2xl border border-gv-border shadow-sm p-6">
                  <h3 className="text-lg font-bold text-gv-text mb-4">All Matching Products ({result.products.length})</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {result.products.slice(0, 8).map((p, i) => (
                      <div key={i} className={`rounded-xl border p-4 ${p.product_name === result.prediction?.product_name ? 'border-gv-accent bg-gv-accent/5' : 'border-gv-border bg-gv-bg/30'}`}>
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <p className="text-xs font-bold text-gv-accent">{p.company}</p>
                            <h4 className="font-bold text-gv-text">{p.product_name}</h4>
                          </div>
                          {p.product_name === result.prediction?.product_name && (
                            <span className="px-2 py-0.5 rounded-full bg-gv-accent text-white text-[10px] font-bold">TOP</span>
                          )}
                        </div>
                        <div className="space-y-1 text-xs">
                          <div className="flex justify-between"><span className="text-gv-muted">Chemical:</span><span className="font-semibold text-gv-text">{p.active_ingredient || '—'}</span></div>
                          <div className="flex justify-between"><span className="text-gv-muted">Category:</span><span className="font-semibold text-gv-text">{p.category || '—'}</span></div>
                          <div className="flex justify-between"><span className="text-gv-muted">Price:</span><span className="font-semibold text-gv-text">{p.avg_price_pkr ? `₨${p.avg_price_pkr}` : '—'}</span></div>
                          <div className="flex justify-between"><span className="text-gv-muted">Stock:</span><span className="font-semibold text-gv-text">{p.stock_status || '—'}</span></div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
