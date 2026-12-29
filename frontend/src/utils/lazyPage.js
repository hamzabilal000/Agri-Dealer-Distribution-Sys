import { createElement, lazy, useState } from 'react'
import PageLoadFailed from '../components/PageLoadFailed.jsx'
import { siteAnswers } from './siteAnswers.js'

const RELOADED = 'pageReloaded'
const pages = []

// Gets the files of the other pages one by one while the user reads the first page, so a menu click opens at once.
// Not when the phone is set to save data. A file that fails here is simply asked for again on the click.
export function loadOtherPages() {
  if (navigator.connection?.saveData) return
  const idle = window.requestIdleCallback || ((work) => setTimeout(work, 500))
  const next = (i) => { if (i < pages.length) idle(() => pages[i]().catch(() => {}).finally(() => next(i + 1))) }
  const timer = setTimeout(() => next(0), 1500)
  return () => clearTimeout(timer)
}

// After a new deploy the old page files are gone, so an open app reloads once to get the new ones.
// The mark stays until a page file loads, so a file that is really missing cannot cause a loop.
export function lazyPage(getFile) {
  let ready = null
  const load = async () => { const page = await getFile(); ready = page.default; return page }
  pages.push(load)
  const Lazy = lazy(async () => {
    try {
      const page = await load()
      try { sessionStorage.removeItem(RELOADED) } catch { /* storage is blocked */ }
      return page
    } catch {
      if (await siteAnswers() && markReload()) {
        window.location.reload()
        return new Promise(() => {}) // keep the placeholder until the reload happens
      }
      return { default: PageLoadFailed }
    }
  })
  // React shows the placeholder for about 0.3 seconds even when the file is already here, so a ready page is used directly.
  // The choice is made once for each visit, or the page would start again in the middle of a form.
  return function Page() {
    const [Now] = useState(() => ready || Lazy)
    return createElement(Now)
  }
}

// False when the page was already reloaded, or when that cannot be remembered
function markReload() {
  try {
    if (sessionStorage.getItem(RELOADED)) return false
    sessionStorage.setItem(RELOADED, '1')
    return true
  } catch {
    return false
  }
}
