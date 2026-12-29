import { useEffect, useState } from 'react'

// Gives the value after the user stops typing, so a search asks the server once and not for every letter
export function useDebounced(value, wait = 250) {
  const [late, setLate] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setLate(value), wait)
    return () => clearTimeout(timer)
  }, [value, wait])
  return late
}
