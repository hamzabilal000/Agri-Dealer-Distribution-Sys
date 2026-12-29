import { useEffect, useRef, useState } from 'react'

const TIME = 600
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// A number that runs up to its value once. `show` turns it into text, for example "Rs 1,500".
export default function CountUp({ value, show }) {
  const [now, setNow] = useState(() => (still() ? value : 0))
  const from = useRef(now)
  useEffect(() => {
    const start = performance.now(), first = still() ? value : from.current
    let frame = requestAnimationFrame(function step(time) {
      const part = Math.min(1, Math.max(0, time - start) / TIME)
      const next = part === 1 ? value : first + (value - first) * (1 - (1 - part) ** 3)
      from.current = next
      setNow(next)
      if (part < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <span className="tabular-nums">{show(now)}</span>
}
