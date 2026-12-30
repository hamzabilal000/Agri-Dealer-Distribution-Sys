import { useEffect, useRef } from 'react'

const DONE = 'newVersionOpened'
const EVERY = 15 * 60 * 1000
const mainFile = (html) => html.match(/\/assets\/index-[\w-]+\.js/)?.[0]
const openFile = () => mainFile(document.querySelector('script[type="module"][src]')?.src || '')

// The name of the newer main file on the website, or nothing when this is the newest one
async function newerFile() {
  const now = openFile()
  if (!now) return null // the development server has no such file
  try {
    const res = await fetch('/index.html', { cache: 'no-store', signal: AbortSignal.timeout(10000) })
    const latest = res.ok ? mainFile(await res.text()) : null
    return latest && latest !== now ? latest : null
  } catch {
    return null // no internet: ask again later
  }
}

// Only once for each version, so an old copy kept by the browser cannot cause a loop
function open(file) {
  try {
    if (sessionStorage.getItem(DONE) === file) return
    sessionStorage.setItem(DONE, file)
  } catch { return }
  window.location.reload()
}

// A phone keeps an old tab open for days, so it would never see an update. This looks for a new version when the
// app comes back on the screen, and opens it on the next page change or on Home. Never in the middle of a form.
export function useNewVersion(pathname) {
  const waiting = useRef(null)
  const page = useRef(pathname)

  useEffect(() => {
    let last = Date.now()
    const look = async () => {
      if (document.hidden || Date.now() - last < 60 * 1000) return
      last = Date.now()
      waiting.current = await newerFile()
      if (waiting.current && page.current === '/') open(waiting.current)
    }
    const timer = setInterval(look, EVERY)
    document.addEventListener('visibilitychange', look)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look) }
  }, [])

  useEffect(() => {
    if (page.current === pathname) return
    page.current = pathname
    if (waiting.current) open(waiting.current)
  }, [pathname])
}
