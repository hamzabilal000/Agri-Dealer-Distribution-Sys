import { useState, useEffect } from 'react'
import api, { ONE_MINUTE } from '../services/api.js'
import toast from 'react-hot-toast'
import Modal from '../components/Modal.jsx'
import { useFormId, savedText, notSavedText } from '../utils/useFormId.js'
import ConfirmModal from '../components/ConfirmModal.jsx'
import { HiOutlineCreditCard, HiOutlineCheck, HiOutlinePencil, HiOutlineTrash, HiOutlineX } from 'react-icons/hi'

export default function Payables() {
  const [payables, setPayables] = useState([])
  const [totalPending, setTotalPending] = useState(0)
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState('')
  const [payModal, setPayModal] = useState(null) // holds the entire payable object
  const [payAmount, setPayAmount] = useState('')
  const [payMode, setPayMode] = useState('cash')
  const [editModal, setEditModal] = useState(null)
  const [editAmount, setEditAmount] = useState('')
  const [mounted, setMounted] = useState(false)
  const paymentId = useFormId()
  const [deleteTarget, setDeleteTarget] = useState(null)

  const fetchPayables = () => {
    const params = {}
    if (filterStatus) params.status = filterStatus
    api.get('/payables', { params }).then(r => {
      setPayables(r.data.payables); setTotalPending(r.data.totalPendingAmount)
    }).catch(() => {}).finally(() => setLoading(false))
  }

  useEffect(() => { fetchPayables() }, [filterStatus])
  useEffect(() => { setTimeout(() => setMounted(true), 100) }, [])

  const handlePay = async () => {
    if (!payAmount || Number(payAmount) <= 0) return toast.error('Enter valid amount')
    const payable = payModal
    const maxPayable = payable.amount - (payable.paidAmount || 0)
    if (Number(payAmount) > maxPayable) {
      return toast.error(`Maximum payable amount is ₨${maxPayable.toLocaleString()}`)
    }
    try {
      const { data } = await api.post(`/payables/${payable._id}/pay`, { requestId: paymentId.get(), paidAmount: Number(payAmount), mode: payMode }, ONE_MINUTE)
      toast.success(savedText(data, `₨${Number(payAmount).toLocaleString()} payment recorded!`)); paymentId.renew()
      setPayModal(null); setPayAmount(''); fetchPayables()
    } catch (err) { toast.error(notSavedText(err)) }
  }

  const handleEdit = async () => {
    if (!editAmount) return toast.error('Enter amount')
    try {
      await api.put(`/payables/${editModal}`, { amount: Number(editAmount) })
      toast.success('Amount updated'); setEditModal(null); setEditAmount(''); fetchPayables()
    } catch (err) { toast.error(err.response?.data?.message || 'Failed') }
  }

  const handleDelete = async () => {
    await api.delete(`/payables/${deleteTarget._id}`, ONE_MINUTE); toast.success('Deleted'); fetchPayables()
  }

  const fmt = (n) => `₨${(Number(n) || 0).toLocaleString()}`

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
      {/* Header */}
      <div className={`transition-all duration-700 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}
        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '16px', marginBottom: '24px' }}
      >
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: '900', color: '#17342c', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '28px' }}>💳</span> Bills to Pay
          </h1>
          <p style={{ color: '#6a8178', fontSize: '13px', marginTop: '2px' }}>Track what you owe to companies</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Total Pending Card */}
          <div style={{
            padding: '10px 20px', borderRadius: '14px',
            background: 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)',
            color: 'white',
          }}>
            <p style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', opacity: 0.8 }}>Total Pending</p>
            <p style={{ fontSize: '20px', fontWeight: '900' }}>{fmt(totalPending)}</p>
          </div>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{
            padding: '10px 16px', borderRadius: '12px', border: '1.5px solid #dde9d7',
            background: 'white', fontSize: '13px', outline: 'none', cursor: 'pointer',
          }}>
            <option value="">All Bills</option>
            <option value="pending">Not Paid</option>
            <option value="partial">Partly Paid</option>
            <option value="paid">Fully Paid</option>
          </select>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '48px' }}>
          <div className="animate-spin rounded-full h-8 w-8 border-4 border-gv-primary border-t-transparent" />
        </div>
      ) : payables.length === 0 ? (
        <div style={{
          background: 'white', borderRadius: '18px', border: '1px solid #dde9d7',
          padding: '48px', textAlign: 'center',
        }}>
          <span style={{ fontSize: '48px', display: 'block', marginBottom: '12px' }}>📋</span>
          <p style={{ color: '#6a8178', fontSize: '14px' }}>No bills found. Credit purchases will show here.</p>
        </div>
      ) : (
        <div className={`transition-all duration-700 delay-200 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
          style={{ background: 'white', borderRadius: '18px', border: '1px solid #dde9d7', overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.04)' }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#f8faf5', borderBottom: '1px solid #dde9d7' }}>
                {['Company', 'Description', 'Total Bill', 'Paid So Far', 'Still Owed', 'Status', 'Actions'].map(h => (
                  <th key={h} style={{
                    textAlign: 'left', padding: '12px 16px', fontSize: '11px',
                    fontWeight: '700', color: '#6a8178', textTransform: 'uppercase', letterSpacing: '0.5px',
                  }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {payables.map((p, idx) => {
                const paid = p.paidAmount || 0
                const remaining = p.amount - paid
                return (
                  <tr key={p._id} style={{
                    borderBottom: idx < payables.length - 1 ? '1px solid #f3f7ef' : 'none',
                    transition: 'background 0.2s',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = '#fafcf8'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <td style={{ padding: '14px 16px', fontWeight: '700', color: '#17342c' }}>{p.companyName}</td>
                    <td style={{ padding: '14px 16px', color: '#6a8178', fontSize: '12px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.description || '—'}</td>
                    <td style={{ padding: '14px 16px', fontWeight: '700', color: '#17342c' }}>{fmt(p.amount)}</td>
                    <td style={{ padding: '14px 16px' }}>
                      <span style={{
                        fontWeight: '700', color: paid > 0 ? '#059669' : '#6a8178',
                        background: paid > 0 ? '#dcfce7' : '#f3f7ef',
                        padding: '3px 10px', borderRadius: '8px', fontSize: '12px',
                      }}>
                        {fmt(paid)}
                      </span>
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <span style={{
                        fontWeight: '800', color: remaining > 0 ? '#dc2626' : '#059669',
                        background: remaining > 0 ? '#fef2f2' : '#dcfce7',
                        padding: '3px 10px', borderRadius: '8px', fontSize: '12px',
                      }}>
                        {fmt(remaining)}
                      </span>
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <span style={{
                        padding: '4px 10px', borderRadius: '8px', fontSize: '10px', fontWeight: '700',
                        textTransform: 'uppercase', letterSpacing: '0.3px',
                        background: p.status === 'paid' ? '#dcfce7' : p.status === 'partial' ? '#fef3c7' : '#fef2f2',
                        color: p.status === 'paid' ? '#15803d' : p.status === 'partial' ? '#b45309' : '#dc2626',
                      }}>{p.status === 'paid' ? 'PAID ✓' : p.status === 'partial' ? 'PARTLY PAID' : 'NOT PAID'}</span>
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {p.status !== 'paid' && (
                          <button onClick={() => { paymentId.renew(); setPayModal(p); setPayAmount('') }} style={{
                            padding: '6px 12px', borderRadius: '8px', border: 'none',
                            background: '#dcfce7', color: '#059669', fontSize: '11px',
                            fontWeight: '700', cursor: 'pointer', transition: 'all 0.2s',
                          }} title="Record Payment">
                            💵 Pay
                          </button>
                        )}
                        <button onClick={() => { setEditModal(p._id); setEditAmount(p.amount) }} style={{
                          padding: '6px', borderRadius: '8px', border: 'none',
                          background: '#eff6ff', color: '#2563eb', cursor: 'pointer',
                          transition: 'all 0.2s', display: 'flex',
                        }}>
                          <HiOutlinePencil style={{ width: '14px', height: '14px' }} />
                        </button>
                        <button onClick={() => setDeleteTarget(p)} style={{
                          padding: '6px', borderRadius: '8px', border: 'none',
                          background: '#fef2f2', color: '#dc2626', cursor: 'pointer',
                          transition: 'all 0.2s', display: 'flex',
                        }}>
                          <HiOutlineTrash style={{ width: '14px', height: '14px' }} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pay Modal */}
      <Modal open={!!payModal} onClose={() => setPayModal(null)} size="sm">
        {payModal && (
          <>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #dde9d7' }}>
              <h2 style={{ fontSize: '18px', fontWeight: '800', color: '#17342c', marginBottom: '4px' }}>Record Payment</h2>
              <p style={{ fontSize: '13px', color: '#6a8178' }}>
                Paying to <strong>{payModal.companyName}</strong>
              </p>
            </div>
            <div style={{ padding: '24px' }}>
              {/* Summary */}
              <div style={{
                display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px',
                marginBottom: '20px',
              }}>
                <div style={{ padding: '10px', borderRadius: '10px', background: '#f3f7ef', textAlign: 'center' }}>
                  <p style={{ fontSize: '10px', fontWeight: '600', color: '#6a8178', textTransform: 'uppercase', marginBottom: '2px' }}>Total Bill</p>
                  <p style={{ fontSize: '16px', fontWeight: '800', color: '#17342c' }}>{fmt(payModal.amount)}</p>
                </div>
                <div style={{ padding: '10px', borderRadius: '10px', background: '#dcfce7', textAlign: 'center' }}>
                  <p style={{ fontSize: '10px', fontWeight: '600', color: '#059669', textTransform: 'uppercase', marginBottom: '2px' }}>Already Paid</p>
                  <p style={{ fontSize: '16px', fontWeight: '800', color: '#059669' }}>{fmt(payModal.paidAmount || 0)}</p>
                </div>
                <div style={{ padding: '10px', borderRadius: '10px', background: '#fef2f2', textAlign: 'center' }}>
                  <p style={{ fontSize: '10px', fontWeight: '600', color: '#dc2626', textTransform: 'uppercase', marginBottom: '2px' }}>Still Owed</p>
                  <p style={{ fontSize: '16px', fontWeight: '800', color: '#dc2626' }}>{fmt(payModal.amount - (payModal.paidAmount || 0))}</p>
                </div>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px', color: '#17342c' }}>
                  How much are you paying now? ₨
                </label>
                <input
                  type="number" min="0"
                  max={payModal.amount - (payModal.paidAmount || 0)}
                  value={payAmount}
                  onChange={e => setPayAmount(e.target.value)}
                  style={{
                    width: '100%', padding: '14px', borderRadius: '12px',
                    border: '2px solid #dde9d7', background: '#f8faf5', fontSize: '18px',
                    fontWeight: '700', color: '#17342c', outline: 'none',
                    textAlign: 'center', boxSizing: 'border-box',
                  }}
                  onFocus={e => { e.target.style.borderColor = '#22a76b'; e.target.style.boxShadow = '0 0 0 4px rgba(34,167,107,0.1)' }}
                  onBlur={e => { e.target.style.borderColor = '#dde9d7'; e.target.style.boxShadow = 'none' }}
                  autoFocus
                  placeholder="0"
                />
                {/* Quick fill button */}
                <button
                  type="button"
                  onClick={() => setPayAmount(String(payModal.amount - (payModal.paidAmount || 0)))}
                  style={{
                    marginTop: '8px', padding: '6px 12px', borderRadius: '8px',
                    border: '1px solid #dde9d7', background: '#f3f7ef',
                    fontSize: '11px', fontWeight: '600', color: '#6a8178', cursor: 'pointer',
                  }}
                >
                  Pay Full Amount: {fmt(payModal.amount - (payModal.paidAmount || 0))}
                </button>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', margin: '14px 0 6px', color: '#17342c' }}>
                  Paid by
                  <select value={payMode} onChange={e => setPayMode(e.target.value)} style={{ display: 'block', width: '100%', marginTop: '6px', padding: '11px 14px', borderRadius: '12px', border: '2px solid #dde9d7', background: 'white', fontSize: '14px' }}>
                    <option value="cash">Cash (goes out of the cash register)</option>
                    <option value="bank_transfer">Bank transfer</option>
                  </select>
                </label>
              </div>

              {/* Preview what will happen */}
              {payAmount && Number(payAmount) > 0 && (
                <div style={{
                  padding: '12px 16px', borderRadius: '10px', background: '#f0fdf4',
                  border: '1px solid #bbf7d0', marginBottom: '16px',
                }}>
                  <p style={{ fontSize: '12px', color: '#15803d', fontWeight: '600' }}>
                    After this payment:
                    <br />
                    • Paid will be: <strong>{fmt((payModal.paidAmount || 0) + Number(payAmount))}</strong>
                    <br />
                    • Remaining will be: <strong>{fmt(Math.max(0, payModal.amount - (payModal.paidAmount || 0) - Number(payAmount)))}</strong>
                    {payModal.amount - (payModal.paidAmount || 0) - Number(payAmount) <= 0 && (
                      <><br />• Status: <strong>✅ FULLY PAID</strong></>
                    )}
                  </p>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button onClick={() => setPayModal(null)} style={{
                  padding: '12px 20px', borderRadius: '12px', border: '1.5px solid #dde9d7',
                  background: 'white', fontSize: '13px', fontWeight: '600', cursor: 'pointer',
                }}>Cancel</button>
                <button onClick={handlePay} style={{
                  padding: '12px 24px', borderRadius: '12px', border: 'none',
                  background: 'linear-gradient(135deg, #059669, #047857)', color: 'white',
                  fontSize: '13px', fontWeight: '700', cursor: 'pointer',
                  boxShadow: '0 6px 16px rgba(5,150,105,0.3)',
                }}>💵 Record Payment</button>
              </div>
            </div>
          </>
        )}
      </Modal>

      {/* Edit Modal */}
      <Modal open={!!editModal} onClose={() => setEditModal(null)} size="sm">
        <div style={{ padding: '20px 24px', borderBottom: '1px solid #dde9d7', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: '18px', fontWeight: '800', color: '#17342c' }}>Edit Total Amount</h2>
          <button onClick={() => setEditModal(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
            <HiOutlineX style={{ width: '20px', height: '20px', color: '#6a8178' }} />
          </button>
        </div>
        <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px', color: '#17342c' }}>Total Bill Amount ₨</label>
            <input type="number" min="0" value={editAmount} onChange={e => setEditAmount(e.target.value)} style={{
              width: '100%', padding: '12px', borderRadius: '12px',
              border: '1.5px solid #dde9d7', background: '#f8faf5', fontSize: '14px',
              color: '#17342c', outline: 'none', boxSizing: 'border-box',
            }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button onClick={() => setEditModal(null)} style={{
              padding: '10px 18px', borderRadius: '10px', border: '1.5px solid #dde9d7',
              background: 'white', fontSize: '13px', fontWeight: '600', cursor: 'pointer',
            }}>Cancel</button>
            <button onClick={handleEdit} style={{
              padding: '10px 20px', borderRadius: '10px', border: 'none',
              background: 'linear-gradient(135deg, #164228, #1a5035)', color: 'white',
              fontSize: '13px', fontWeight: '700', cursor: 'pointer',
            }}>Update Amount</button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        typeText="DELETE"
        title={`Delete the ${fmt(deleteTarget?.amount)} bill of "${deleteTarget?.companyName}"?`}
        message="This payable record will be permanently removed. This action cannot be undone."
      />
    </div>
  )
}
