import { useState } from 'react'
import { siteAnswers } from '../utils/siteAnswers.js'

// Shown in place of a page when its file could not be loaded
export default function PageLoadFailed() {
  const [trying, setTrying] = useState(false)

  const tryAgain = async () => {
    setTrying(true)
    if (await siteAnswers()) window.location.reload()
    else setTrying(false)
  }

  return (
    <div role="alert" className="flex flex-col items-center justify-center gap-4 py-20 px-4 text-center">
      <p className="font-semibold text-gv-text">No internet or server is not answering</p>
      <button onClick={tryAgain} disabled={trying} className="px-6 py-3 rounded-xl bg-gv-primary text-white text-sm font-bold disabled:opacity-60">
        Try again
      </button>
    </div>
  )
}
