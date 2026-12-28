import { lazy } from 'react'
import PageLoadFailed from '../components/PageLoadFailed.jsx'
import { siteAnswers } from './siteAnswers.js'

const RELOADED = 'pageReloaded'

// After a new deploy the old page files are gone, so an open app reloads once to get the new ones.
// The mark stays until a page file loads, so a file that is really missing cannot cause a loop.
export const lazyPage = (load) => lazy(async () => {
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
