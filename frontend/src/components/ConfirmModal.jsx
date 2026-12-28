import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { HiOutlineExclamation, HiOutlineTrash, HiOutlineX } from 'react-icons/hi'

/**
 * ConfirmModal — premium delete / action confirmation dialog
 *
 * Props:
 *   open       — boolean, whether modal is visible
 *   onClose    — called when user cancels (Escape, overlay click, Cancel btn)
 *   onConfirm  — called when user clicks the confirm/delete button. It may return a promise: the box
 *                stays open until it is done, and shows the error when it fails.
 *   title      — heading text  (default: "Are you sure?")
 *   message    — body text     (default: "This action cannot be undone.")
 *   confirmText— confirm button label (default: "Delete")
 *   cancelText — cancel button label  (default: "Cancel")
 *   variant    — "danger" | "warning" (default: "danger")
 *   typeText   — text the user must type before the button works. Capital letters and extra spaces do not matter.
 *   icon       — icon on the confirm button (default: a bin)
 *   children   — extra details shown under the message
 */
export default function ConfirmModal({ open, ...props }) {
  // Closing removes the box, so the typed text and the error are always empty the next time
  return open ? <ConfirmBox {...props} /> : null
}

const clean = (text) => String(text).trim().replace(/\s+/g, ' ').toLowerCase()

function ConfirmBox({
  onClose, onConfirm,
  title = 'Are you sure?',
  message = 'This action cannot be undone. This will be permanently removed.',
  confirmText = 'Delete',
  cancelText = 'Cancel',
  variant = 'danger',
  typeText = '',
  icon: Icon = HiOutlineTrash,
  children,
}) {
  const overlayRef = useRef(null)
  const cancelBtnRef = useRef(null)

  const running = useRef(false) // blocks a second click before the screen has changed
  const [busy, setBusy] = useState(false)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState('')

  const ready = !busy && (!typeText || clean(typed) === clean(typeText))

  const cancel = () => { if (!running.current) onClose() }

  const confirm = async () => {
    if (running.current || !ready) return
    running.current = true
    setBusy(true)
    setError('')
    try {
      await onConfirm()
      onClose()
    } catch (err) {
      setError(err.response?.data?.message || 'No internet or server is not answering. Check the list before you try again.')
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  // Focus cancel button on open, prevent body scroll while open
  useEffect(() => {
    cancelBtnRef.current?.focus()
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])

  // Trap Escape key
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !running.current) onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const isDanger = variant === 'danger'

  // Drawn on top of the whole page, like Modal. Inside the page the footer covers the buttons.
  return createPortal(
    <div
      ref={overlayRef}
      onClick={(e) => { if (e.target === overlayRef.current) cancel() }}
      role="dialog"
      aria-modal="true"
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
        overflowX: 'hidden', overflowY: 'auto', maxHeight: 'calc(100dvh - 32px)',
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
            <button onClick={cancel} disabled={busy} aria-label="Close" style={{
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
          <h3 style={{ fontSize: '18px', fontWeight: '800', color: '#17342c', marginBottom: '8px', lineHeight: 1.3, overflowWrap: 'anywhere' }}>
            {title}
          </h3>
          <p style={{ fontSize: '14px', color: '#6b7280', lineHeight: 1.6, margin: 0, overflowWrap: 'anywhere' }}>
            {message}
          </p>
          {children}
          {typeText && (
            <label style={{ display: 'block', marginTop: '16px', fontSize: '14px', color: '#17342c', overflowWrap: 'anywhere' }}>
              Type <strong>{typeText}</strong> to confirm
              <input
                value={typed} onChange={e => setTyped(e.target.value)} disabled={busy}
                autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                style={{
                  display: 'block', width: '100%', boxSizing: 'border-box', marginTop: '8px', padding: '10px 14px',
                  borderRadius: '12px', border: '1.5px solid #dde9d7', background: '#f3f7ef', fontSize: '16px', color: '#17342c',
                }}
              />
            </label>
          )}
          {error && <p role="alert" style={{ marginTop: '14px', fontSize: '14px', fontWeight: '600', color: '#dc2626', lineHeight: 1.5, overflowWrap: 'anywhere' }}>{error}</p>}
        </div>

        {/* Actions */}
        <div style={{
          display: 'flex', gap: '10px', padding: '0 28px 24px',
          justifyContent: 'flex-end',
        }}>
          <button
            ref={cancelBtnRef}
            onClick={cancel}
            disabled={busy}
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
            onClick={confirm}
            disabled={!ready}
            style={{
              padding: '10px 20px', borderRadius: '12px', border: 'none',
              background: isDanger
                ? 'linear-gradient(135deg, #ef4444, #dc2626)'
                : 'linear-gradient(135deg, #f59e0b, #d97706)',
              color: 'white', fontSize: '14px', fontWeight: '700',
              cursor: ready ? 'pointer' : 'not-allowed', opacity: ready ? 1 : 0.45, transition: 'all 0.2s',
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
            <Icon style={{ width: '16px', height: '16px' }} />
            {busy ? 'Please wait...' : confirmText}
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
    </div>,
    document.body
  )
}
