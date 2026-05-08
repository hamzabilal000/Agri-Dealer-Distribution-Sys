import { useEffect, useRef } from 'react'
import { HiOutlineExclamation, HiOutlineTrash, HiOutlineX } from 'react-icons/hi'

/**
 * ConfirmModal — premium delete / action confirmation dialog
 *
 * Props:
 *   open       — boolean, whether modal is visible
 *   onClose    — called when user cancels (Escape, overlay click, Cancel btn)
 *   onConfirm  — called when user clicks the confirm/delete button
 *   title      — heading text  (default: "Are you sure?")
 *   message    — body text     (default: "This action cannot be undone.")
 *   confirmText— confirm button label (default: "Delete")
 *   cancelText — cancel button label  (default: "Cancel")
 *   variant    — "danger" | "warning" (default: "danger")
 */
export default function ConfirmModal({
  open, onClose, onConfirm,
  title = 'Are you sure?',
  message = 'This action cannot be undone. This will be permanently removed.',
  confirmText = 'Delete',
  cancelText = 'Cancel',
  variant = 'danger',
}) {
  const overlayRef = useRef(null)
  const cancelBtnRef = useRef(null)

  // Focus cancel button on open, trap Escape key
  useEffect(() => {
    if (!open) return
    cancelBtnRef.current?.focus()
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    // Prevent body scroll while open
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null

  const isDanger = variant === 'danger'

  return (
    <div
      ref={overlayRef}
      onClick={(e) => { if (e.target === overlayRef.current) onClose() }}
      style={{
        position: 'fixed', inset: 0, zIndex: 99999,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
        animation: 'cfmOverlayIn 0.2s ease-out',
      }}
    >
      <div style={{
        background: 'white', borderRadius: '20px', width: '100%', maxWidth: '400px',
        margin: '16px', boxShadow: '0 24px 48px rgba(0,0,0,0.2), 0 0 0 1px rgba(0,0,0,0.05)',
        animation: 'cfmPanelIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        overflow: 'hidden',
      }}>
        {/* Top accent bar */}
        <div style={{
          height: '4px',
          background: isDanger
            ? 'linear-gradient(90deg, #ef4444, #dc2626)'
            : 'linear-gradient(90deg, #f59e0b, #d97706)',
        }} />

        <div style={{ padding: '28px 28px 24px' }}>
          {/* Icon + Close */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div style={{
              width: '48px', height: '48px', borderRadius: '14px',
              background: isDanger ? '#fef2f2' : '#fffbeb',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
            }}>
              <HiOutlineExclamation style={{
                width: '24px', height: '24px',
                color: isDanger ? '#dc2626' : '#d97706',
              }} />
            </div>
            <button onClick={onClose} style={{
              background: 'none', border: 'none', cursor: 'pointer', padding: '4px',
              borderRadius: '8px', color: '#9ca3af', transition: 'all 0.2s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = '#f3f4f6'; e.currentTarget.style.color = '#374151' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#9ca3af' }}
            >
              <HiOutlineX style={{ width: '20px', height: '20px' }} />
            </button>
          </div>

          {/* Text */}
          <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#17342c', marginBottom: '8px', lineHeight: 1.3 }}>
            {title}
          </h3>
          <p style={{ fontSize: '14px', color: '#6b7280', lineHeight: 1.6, margin: 0 }}>
            {message}
          </p>
        </div>

        {/* Actions */}
        <div style={{
          display: 'flex', gap: '10px', padding: '0 28px 24px',
          justifyContent: 'flex-end',
        }}>
          <button
            ref={cancelBtnRef}
            onClick={onClose}
            style={{
              padding: '10px 20px', borderRadius: '12px',
              border: '1.5px solid #e5e7eb', background: 'white',
              fontSize: '14px', fontWeight: '600', color: '#374151',
              cursor: 'pointer', transition: 'all 0.2s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = '#f9fafb'; e.currentTarget.style.borderColor = '#d1d5db' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'white'; e.currentTarget.style.borderColor = '#e5e7eb' }}
          >
            {cancelText}
          </button>
          <button
            onClick={() => { onConfirm(); onClose() }}
            style={{
              padding: '10px 20px', borderRadius: '12px', border: 'none',
              background: isDanger
                ? 'linear-gradient(135deg, #ef4444, #dc2626)'
                : 'linear-gradient(135deg, #f59e0b, #d97706)',
              color: 'white', fontSize: '14px', fontWeight: '700',
              cursor: 'pointer', transition: 'all 0.2s',
              boxShadow: isDanger
                ? '0 4px 12px rgba(239,68,68,0.3)'
                : '0 4px 12px rgba(245,158,11,0.3)',
              display: 'flex', alignItems: 'center', gap: '6px',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.transform = 'scale(1.02)'
              e.currentTarget.style.boxShadow = isDanger
                ? '0 6px 20px rgba(239,68,68,0.4)'
                : '0 6px 20px rgba(245,158,11,0.4)'
            }}
            onMouseLeave={e => {
              e.currentTarget.style.transform = 'scale(1)'
              e.currentTarget.style.boxShadow = isDanger
                ? '0 4px 12px rgba(239,68,68,0.3)'
                : '0 4px 12px rgba(245,158,11,0.3)'
            }}
          >
            <HiOutlineTrash style={{ width: '16px', height: '16px' }} />
            {confirmText}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes cfmOverlayIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes cfmPanelIn {
          from { opacity: 0; transform: scale(0.92) translateY(8px); }
          to   { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  )
}
