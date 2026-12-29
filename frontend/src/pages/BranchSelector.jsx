import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import api, { ONE_MINUTE } from '../services/api.js'
import toast from 'react-hot-toast'
import { useFormId, savedText, notSavedText } from '../utils/useFormId.js'
import { HiOutlineOfficeBuilding, HiOutlinePlus, HiOutlineCheck, HiOutlineX } from 'react-icons/hi'

export default function BranchSelector() {
  const navigate = useNavigate()
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)
  const [newBranch, setNewBranch] = useState({ name: '', code: '', address: '', phone: '', manager: '' })
  const [saving, setSaving] = useState(false)
  const newBranchId = useFormId()

  useEffect(() => {
    fetchBranches()
    setTimeout(() => setMounted(true), 100)
  }, [])

  const fetchBranches = async () => {
    try {
      const { data } = await api.get('/branches', ONE_MINUTE)
      if (!Array.isArray(data.branches)) throw new Error('Unexpected answer from the server')
      setFailed(false)
      setBranches(data.branches)
      // If only one branch, auto-select it
      if (data.branches.length === 1) {
        selectBranch(data.branches[0])
      }
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }

  const selectBranch = (branch) => {
    localStorage.setItem('selectedBranch', JSON.stringify(branch))
    localStorage.setItem('selectedBranchId', branch._id)
    toast.success(`Switched to ${branch.name}`)
    navigate('/')
  }

  const handleAddBranch = async (e) => {
    e.preventDefault()
    if (!newBranch.name || !newBranch.code) return toast.error('Branch name and code are required')
    setSaving(true)
    try {
      const { data } = await api.post('/branches', { ...newBranch, requestId: newBranchId.get() }, ONE_MINUTE)
      toast.success(savedText(data, 'Branch added!'))
      setShowAddForm(false)
      setNewBranch({ name: '', code: '', address: '', phone: '', manager: '' })
      fetchBranches()
    } catch (err) {
      toast.error(notSavedText(err))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'linear-gradient(135deg, #0a1f14 0%, #164228 40%, #1a5035 70%, #0e2d1b 100%)',
      }}>
        <div style={{
          width: '48px', height: '48px', border: '4px solid rgba(34,167,107,0.3)',
          borderTop: '4px solid #22a76b', borderRadius: '50%',
          animation: 'spin 1s linear infinite',
        }} />
      </div>
    )
  }

  // Not the same as "no branches": the list could not be loaded
  if (failed) {
    return (
      <div role="alert" style={{
        minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px', padding: '24px', textAlign: 'center',
        background: 'linear-gradient(135deg, #0a1f14 0%, #164228 40%, #1a5035 70%, #0e2d1b 100%)',
      }}>
        <p style={{ fontSize: '15px', color: 'rgba(255,255,255,0.85)' }}>No internet or server is not answering</p>
        <button onClick={() => { setLoading(true); fetchBranches() }} style={{
          padding: '12px 28px', borderRadius: '12px', border: 'none', cursor: 'pointer',
          background: '#22a76b', color: 'white', fontWeight: '700', fontSize: '15px',
        }}>
          Try again
        </button>
      </div>
    )
  }

  // If no branches exist, redirect to setup page
  if (branches.length === 0) {
    navigate('/branch-setup')
    return null
  }

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'linear-gradient(135deg, #0a1f14 0%, #164228 40%, #1a5035 70%, #0e2d1b 100%)',
      padding: '24px',
    }}>
      {/* Floating orbs */}
      <div style={{
        position: 'fixed', width: '400px', height: '400px', borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(34,167,107,0.12) 0%, transparent 70%)',
        top: '-5%', right: '-5%', animation: 'bsFloat 8s ease-in-out infinite',
      }} />
      <div style={{
        position: 'fixed', width: '300px', height: '300px', borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(34,167,107,0.08) 0%, transparent 70%)',
        bottom: '10%', left: '-3%', animation: 'bsFloat 10s ease-in-out infinite reverse',
      }} />

      <div style={{ maxWidth: '620px', width: '100%', position: 'relative', zIndex: 10 }}>
        {/* Header */}
        <div className={`transition-all duration-700 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`} style={{ textAlign: 'center', marginBottom: '32px' }}>
          <div style={{
            width: '56px', height: '56px', borderRadius: '16px',
            background: 'linear-gradient(135deg, #22a76b, #16a34a)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 16px', boxShadow: '0 12px 30px rgba(34,167,107,0.3)',
          }}>
            <span style={{ fontSize: '28px' }}>🏢</span>
          </div>
          <h1 style={{ fontSize: '28px', fontWeight: '900', color: 'white', marginBottom: '8px' }}>Select Your Branch</h1>
          <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '15px' }}>Choose a branch to manage</p>
        </div>

        {/* Branch Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: branches.length > 2 ? 'repeat(2, 1fr)' : branches.length === 2 ? 'repeat(2, 1fr)' : '1fr', gap: '16px', marginBottom: '20px' }}>
          {branches.map((b, i) => (
            <div
              key={b._id}
              className={`transition-all duration-700`}
              style={{
                transitionDelay: `${(i + 1) * 150}ms`,
                opacity: mounted ? 1 : 0,
                transform: mounted ? 'translateY(0)' : 'translateY(24px)',
              }}
            >
              <button
                onClick={() => selectBranch(b)}
                style={{
                  width: '100%', textAlign: 'left', padding: '24px', borderRadius: '20px',
                  background: 'rgba(255,255,255,0.95)', border: b.isMain ? '2px solid #22a76b' : '2px solid transparent',
                  cursor: 'pointer', transition: 'all 0.3s ease',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.transform = 'translateY(-4px)'
                  e.currentTarget.style.boxShadow = '0 16px 40px rgba(0,0,0,0.25)'
                  e.currentTarget.style.borderColor = '#22a76b'
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.transform = 'translateY(0)'
                  e.currentTarget.style.boxShadow = '0 8px 24px rgba(0,0,0,0.15)'
                  e.currentTarget.style.borderColor = b.isMain ? '#22a76b' : 'transparent'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <div style={{
                    width: '44px', height: '44px', borderRadius: '12px',
                    background: b.isMain ? 'linear-gradient(135deg, #22a76b, #16a34a)' : 'linear-gradient(135deg, #164228, #1a5035)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <span style={{ color: 'white', fontWeight: '800', fontSize: '14px' }}>{b.code}</span>
                  </div>
                  {b.isMain && (
                    <span style={{
                      padding: '4px 10px', borderRadius: '8px', fontSize: '10px',
                      fontWeight: '700', background: '#dcfce7', color: '#15803d',
                      textTransform: 'uppercase', letterSpacing: '0.5px',
                    }}>Main</span>
                  )}
                </div>
                <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#17342c', marginBottom: '4px' }}>{b.name}</h3>
                {b.address && <p style={{ fontSize: '12px', color: '#6a8178', margin: '4px 0' }}>📍 {b.address}</p>}
                {b.manager && <p style={{ fontSize: '12px', color: '#6a8178', margin: '2px 0' }}>👤 {b.manager}</p>}
                {b.phone && <p style={{ fontSize: '12px', color: '#6a8178', margin: '2px 0' }}>📞 {b.phone}</p>}
                <div style={{
                  marginTop: '14px', display: 'flex', alignItems: 'center', gap: '8px',
                  color: '#22a76b', fontSize: '13px', fontWeight: '700',
                }}>
                  Open this branch →
                </div>
              </button>
            </div>
          ))}
        </div>

        {/* Add Branch Button */}
        <div className={`transition-all duration-700`} style={{
          transitionDelay: `${(branches.length + 1) * 150}ms`,
          opacity: mounted ? 1 : 0,
          transform: mounted ? 'translateY(0)' : 'translateY(24px)',
        }}>
          {!showAddForm ? (
            <button
              onClick={() => { newBranchId.renew(); setShowAddForm(true) }}
              style={{
                width: '100%', padding: '16px', borderRadius: '16px', border: '2px dashed rgba(255,255,255,0.2)',
                background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.6)',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                gap: '8px', fontSize: '14px', fontWeight: '600', transition: 'all 0.3s ease',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.borderColor = 'rgba(34,167,107,0.4)'
                e.currentTarget.style.background = 'rgba(34,167,107,0.1)'
                e.currentTarget.style.color = '#22a76b'
              }}
              onMouseLeave={e => {
                e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'
                e.currentTarget.style.background = 'rgba(255,255,255,0.05)'
                e.currentTarget.style.color = 'rgba(255,255,255,0.6)'
              }}
            >
              <HiOutlinePlus style={{ width: '18px', height: '18px' }} />
              Add New Branch
            </button>
          ) : (
            <div style={{
              background: 'rgba(255,255,255,0.95)', borderRadius: '20px', padding: '24px',
              boxShadow: '0 16px 40px rgba(0,0,0,0.2)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <h3 style={{ fontWeight: '700', fontSize: '16px', color: '#17342c' }}>Add New Branch</h3>
                <button onClick={() => setShowAddForm(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                  <HiOutlineX style={{ width: '20px', height: '20px', color: '#6a8178' }} />
                </button>
              </div>
              <form onSubmit={handleAddBranch} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: '600', marginBottom: '4px', color: '#17342c' }}>Name *</label>
                    <input value={newBranch.name} onChange={e => setNewBranch({...newBranch, name: e.target.value})} placeholder="Branch name" required style={inputStyle} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: '600', marginBottom: '4px', color: '#17342c' }}>Code *</label>
                    <input value={newBranch.code} onChange={e => setNewBranch({...newBranch, code: e.target.value})} placeholder="e.g. BR01" required maxLength={6} style={inputStyle} />
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: '600', marginBottom: '4px', color: '#17342c' }}>Address</label>
                  <input value={newBranch.address} onChange={e => setNewBranch({...newBranch, address: e.target.value})} placeholder="Branch address" style={inputStyle} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: '600', marginBottom: '4px', color: '#17342c' }}>Phone</label>
                    <input value={newBranch.phone} onChange={e => setNewBranch({...newBranch, phone: e.target.value})} placeholder="Phone" style={inputStyle} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: '600', marginBottom: '4px', color: '#17342c' }}>Manager</label>
                    <input value={newBranch.manager} onChange={e => setNewBranch({...newBranch, manager: e.target.value})} placeholder="Manager name" style={inputStyle} />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                  <button type="button" onClick={() => setShowAddForm(false)} style={{
                    padding: '10px 20px', borderRadius: '10px', border: '1px solid #dde9d7',
                    background: 'white', fontSize: '13px', fontWeight: '600', cursor: 'pointer',
                  }}>Cancel</button>
                  <button type="submit" disabled={saving} style={{
                    padding: '10px 20px', borderRadius: '10px', border: 'none',
                    background: 'linear-gradient(135deg, #164228, #1a5035)', color: 'white',
                    fontSize: '13px', fontWeight: '700', cursor: 'pointer',
                  }}>{saving ? 'Creating...' : 'Create Branch'}</button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes bsFloat {
          0%, 100% { transform: translate(0, 0) scale(1); }
          33% { transform: translate(15px, -20px) scale(1.05); }
          66% { transform: translate(-10px, 15px) scale(0.95); }
        }
      `}</style>
    </div>
  )
}

const inputStyle = {
  width: '100%', padding: '10px 14px', borderRadius: '10px',
  border: '1.5px solid #dde9d7', background: '#f8faf5', fontSize: '13px',
  color: '#17342c', outline: 'none', boxSizing: 'border-box',
}
