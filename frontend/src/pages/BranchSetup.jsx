import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import api, { ONE_MINUTE } from '../services/api.js'
import { newId, notSavedText } from '../utils/useFormId.js'
import toast from 'react-hot-toast'
import { HiOutlineOfficeBuilding, HiOutlineArrowRight } from 'react-icons/hi'

export default function BranchSetup() {
  const { selectBranch } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', code: '', address: '', phone: '', manager: '' })
  const [saving, setSaving] = useState(false)
  const [requestId] = useState(newId) // this page makes one branch and is then left
  const [mounted, setMounted] = useState(false)

  useState(() => { setTimeout(() => setMounted(true), 100) })

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.name || !form.code) return toast.error('Branch name and code are required')
    setSaving(true)
    try {
      const { data } = await api.post('/branches', { ...form, requestId }, ONE_MINUTE)
      if (data.success) {
        toast.success('Branch created! Welcome to GreenVault.')
        selectBranch(data.branch)
        navigate('/')
      }
    } catch (err) {
      toast.error(notSavedText(err))
    } finally {
      setSaving(false)
    }
  }

  const inp = 'w-full px-4 py-3 rounded-xl border-2 border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition-all'

  return (
    <div style={{
      minHeight: '100vh', width: '100vw', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'linear-gradient(135deg, #0a1f14 0%, #164228 40%, #1a5035 70%, #0e2d1b 100%)',
      padding: '24px',
    }}>
      {/* Decorative orbs */}
      <div style={{ position: 'fixed', width: '400px', height: '400px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(34,167,107,0.12) 0%, transparent 70%)', top: '-100px', right: '-50px', animation: 'loginFloat 8s ease-in-out infinite' }} />
      <div style={{ position: 'fixed', width: '300px', height: '300px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(34,167,107,0.08) 0%, transparent 70%)', bottom: '-50px', left: '-80px', animation: 'loginFloat 10s ease-in-out infinite reverse' }} />

      <div className={`transition-[opacity,transform] duration-1000 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}
        style={{ width: '100%', maxWidth: '520px', position: 'relative', zIndex: 10 }}
      >
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <div style={{
            width: '64px', height: '64px', borderRadius: '18px',
            background: 'linear-gradient(135deg, #22a76b 0%, #16a34a 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 16px', boxShadow: '0 16px 36px rgba(34,167,107,0.3)',
          }}>
            <HiOutlineOfficeBuilding style={{ width: '32px', height: '32px', color: 'white' }} />
          </div>
          <h1 style={{ fontSize: '28px', fontWeight: '900', color: 'white', marginBottom: '8px' }}>
            Set Up Your First Branch
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '14px', lineHeight: '1.6', maxWidth: '380px', margin: '0 auto' }}>
            Every branch is an independent workspace with its own inventory, customers, sales, and reports. Create your first branch to get started.
          </p>
        </div>

        {/* Card */}
        <div style={{
          background: 'rgba(255,255,255,0.97)', borderRadius: '22px',
          boxShadow: '0 24px 48px rgba(0,0,0,0.3)', padding: '32px',
        }}>
          <form onSubmit={handleSubmit}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div style={{ gridColumn: 'span 2' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#17342c', marginBottom: '6px' }}>Branch Name *</label>
                <input value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="e.g. Main Store" className={inp} required />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#17342c', marginBottom: '6px' }}>Branch Code *</label>
                <input value={form.code} onChange={e => setForm({...form, code: e.target.value.toUpperCase()})} placeholder="e.g. MAIN" className={inp} required style={{ textTransform: 'uppercase' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#17342c', marginBottom: '6px' }}>Phone</label>
                <input value={form.phone} onChange={e => setForm({...form, phone: e.target.value})} placeholder="Optional" className={inp} />
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#17342c', marginBottom: '6px' }}>Address</label>
                <input value={form.address} onChange={e => setForm({...form, address: e.target.value})} placeholder="Optional" className={inp} />
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#17342c', marginBottom: '6px' }}>Manager</label>
                <input value={form.manager} onChange={e => setForm({...form, manager: e.target.value})} placeholder="Optional" className={inp} />
              </div>
            </div>

            <button type="submit" disabled={saving} style={{
              width: '100%', marginTop: '24px', padding: '14px', borderRadius: '14px', border: 'none',
              background: saving ? '#9ca3af' : 'linear-gradient(135deg, #164228, #1a5035)',
              color: 'white', fontWeight: '700', fontSize: '15px', cursor: saving ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              boxShadow: '0 8px 24px rgba(22,66,40,0.3)', transition: 'all 0.3s',
            }}>
              {saving ? 'Creating...' : <><span>Create Branch & Get Started</span><HiOutlineArrowRight style={{ width: '18px', height: '18px' }} /></>}
            </button>
          </form>
        </div>

        <p style={{ textAlign: 'center', fontSize: '11px', color: 'rgba(255,255,255,0.25)', marginTop: '20px' }}>
          You can create additional branches later from the Branch Management module.
        </p>
      </div>

      <style>{`
        @keyframes loginFloat {
          0%, 100% { transform: translate(0, 0) scale(1); }
          33% { transform: translate(15px, -20px) scale(1.05); }
          66% { transform: translate(-10px, 15px) scale(0.95); }
        }
      `}</style>
    </div>
  )
}
