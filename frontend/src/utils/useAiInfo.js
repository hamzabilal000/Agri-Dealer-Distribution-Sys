import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../services/api.js'

const SLOW = 3000
const AGAIN = 6000
const GIVE_UP = 3 * 60 * 1000

/**
 * Is the AI service awake? It sleeps when nobody uses it and needs about a minute to start,
 * so one failed check says nothing. This asks again until it answers.
 * status: 'checking' | 'starting' | 'ready' | 'down'
 */
export function useAiInfo() {
  const [info, setInfo] = useState(null)
  const [status, setStatus] = useState('checking')
  const run = useRef(0) // only the newest round of checks may change the screen
  const timer = useRef(0)

  const check = useCallback(() => {
    const mine = ++run.current, started = Date.now()
    const still = () => mine === run.current
    clearTimeout(timer.current)
    timer.current = setTimeout(() => { if (still()) setStatus((s) => (s === 'ready' ? s : 'starting')) }, SLOW)
    const once = () => api.get('/predict/info').then(({ data }) => {
      if (!still()) return
      clearTimeout(timer.current)
      setInfo(data)
      setStatus('ready')
    }).catch(() => {
      if (!still()) return
      clearTimeout(timer.current)
      if (Date.now() - started > GIVE_UP) return setStatus('down')
      setStatus('starting')
      timer.current = setTimeout(once, AGAIN)
    })
    once()
  }, [])

  // An answer in the chat is the best proof that it works, better than a check that failed
  const answered = useCallback(() => {
    if (status === 'ready') return
    run.current++
    clearTimeout(timer.current)
    setStatus('ready')
    api.get('/predict/info').then(({ data }) => setInfo(data)).catch(() => {})
  }, [status])

  useEffect(() => {
    check()
    return () => { run.current += 1; clearTimeout(timer.current) } // eslint-disable-line react-hooks/exhaustive-deps -- a counter, not an element
  }, [check])

  return { info, status, check, answered }
}
