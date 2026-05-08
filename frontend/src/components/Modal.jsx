import { useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'

/**
 * Modal component — renders a centered popup with blurred backdrop.
 *
 * WHY THIS WORKS:
 * 1. Uses createPortal → renders at document.body level, NOT inside page flow
 * 2. Uses position:fixed + inset:0 → covers entire viewport
 * 3. Uses flexbox centering → always perfectly centered on all screen sizes
 * 4. backdrop-filter: blur() → blurs everything behind the overlay
 * 5. Click outside (on overlay) → closes modal
 * 6. ESC key → closes modal
 * 7. Body scroll is locked while open
 *
 * Props:
 *   open     - boolean, whether modal is visible
 *   onClose  - function, called when user clicks outside or presses ESC
 *   size     - 'sm' | 'md' | 'lg' | 'xl' | '2xl' (max-width of the panel)
 *   children - the modal content (header, form, etc.)
 */

const SIZE_MAP = {
  sm:   '400px',
  md:   '512px',
  lg:   '672px',
  xl:   '768px',
  '2xl': '896px',
}

export default function Modal({ open, onClose, children, size = 'md' }) {

  // ── ESC key handler ──
  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape') onClose()
  }, [onClose])

  useEffect(() => {
    if (!open) return
    // Lock body scroll
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Listen for ESC
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = originalOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, handleKeyDown])

  if (!open) return null

  const maxWidth = SIZE_MAP[size] || SIZE_MAP.md

  // ── Render via Portal at body level ──
  return createPortal(
    <div
      className="gv-modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="gv-modal-panel"
        style={{ maxWidth }}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  )
}
