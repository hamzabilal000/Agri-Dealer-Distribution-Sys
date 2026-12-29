import { useEffect } from 'react'

const PHONE = '(max-width: 768px)'

// On a phone a wide table hides its last columns, and those are the amount due and the buttons.
// This writes the heading next to every value, and index.css then shows each row as a card.
// It works for every table inside `root`, so a new page needs nothing extra.
function writeLabels(root) {
  root.querySelectorAll('table').forEach((table) => {
    const heads = [...(table.tHead?.rows[0]?.cells || [])].map((cell) => cell.textContent.trim())
    const buttons = /^actions?$/i.test(heads.at(-1) || '')
    if (heads.length < 5 && !buttons) return
    table.dataset.cards = ''
    for (const row of table.tBodies[0]?.rows || []) {
      if (row.cells.length !== heads.length) continue
      heads.forEach((head, i) => {
        const cell = row.cells[i]
        cell.dataset.label = head
        cell.toggleAttribute('data-empty', ['', '—'].includes(cell.textContent.trim()) && !cell.querySelector('button, a, input'))
        cell.toggleAttribute('data-buttons', buttons && i === heads.length - 1)
      })
    }
  })
}

export function usePhoneTables(ref) {
  useEffect(() => {
    const root = ref.current
    const phone = window.matchMedia(PHONE)
    let frame = 0
    const later = () => {
      if (!phone.matches || frame) return
      frame = requestAnimationFrame(() => { frame = 0; writeLabels(root) })
    }
    const watch = new MutationObserver(later)
    watch.observe(root, { childList: true, subtree: true, characterData: true })
    phone.addEventListener('change', later)
    later()
    return () => { watch.disconnect(); phone.removeEventListener('change', later); cancelAnimationFrame(frame) }
  }, [ref])
}
