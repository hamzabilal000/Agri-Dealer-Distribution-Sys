import { useEffect, useState } from 'react'
import { HiOutlineCamera, HiOutlinePhotograph, HiOutlineX } from 'react-icons/hi'

const EXAMPLES = ['Kapas mein safed makhi hai', 'Aslam ka udhaar kitna hai?', 'کپاس کے پتے مڑ رہے ہیں', 'Kaun si dawai kam hai?', '2 botal Acephate ka bill banao']
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Shows what can be asked, one example after the other, until the first letter is typed
function Examples() {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (still()) return undefined
    const timer = setInterval(() => setN((i) => i + 1), 3500)
    return () => clearInterval(timer)
  }, [])
  const text = EXAMPLES[n % EXAMPLES.length]
  return <span key={n} aria-hidden="true" dir="auto" className="ai-example">{text}</span>
}

// The writing box: camera, gallery, text and Send in one bar
export default function Composer({ text, setText, photo, setPhoto, busy, first, onSend, onCamera, onGallery, inputRef }) {
  const ready = !busy && Boolean(text.trim() || photo)
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSend() }} className="ai-composer">
      {photo && (
        <div className="animate-scaleIn flex items-center gap-3 px-1.5 pt-1.5 pb-2">
          <span className="relative shrink-0">
            <img src={photo} alt="Photo to send" className="w-16 h-16 rounded-xl object-cover" />
            <button type="button" onClick={() => setPhoto('')} aria-label="Remove photo" className="tiny absolute -top-2 -right-2 flex items-center justify-center w-7 h-7 rounded-full border-2 border-white bg-red-600 text-white hover:bg-red-700"><HiOutlineX className="w-4 h-4" /></button>
          </span>
          <span className="text-sm font-semibold text-gv-text">Photo tayyar hai. Send dabayein.</span>
        </div>
      )}
      <div className="flex items-center gap-1">
        <button type="button" onClick={onCamera} aria-label="Take a photo" title="Take a photo" className="shrink-0 p-2.5 rounded-full text-gv-primary hover:bg-gv-accent/15"><HiOutlineCamera className="w-6 h-6" /></button>
        <button type="button" onClick={onGallery} aria-label="Choose a photo" title="Choose a photo" className="shrink-0 p-2.5 rounded-full text-gv-primary hover:bg-gv-accent/15"><HiOutlinePhotograph className="w-6 h-6" /></button>
        <div className="relative flex-1 min-w-0">
          {!text && first && <Examples />}
          <input
            ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} dir="auto" maxLength={2000} aria-label="Your message"
            placeholder={first ? '' : 'Yahan likhein...'}
            className="relative w-full px-2 py-3 bg-transparent text-base text-gv-text placeholder:text-gv-muted focus:outline-none"
          />
        </div>
        <button type="submit" disabled={!ready} aria-label="Send" className={`ai-send ${ready ? 'ai-send-ready' : ''}`}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg>
        </button>
      </div>
    </form>
  )
}
