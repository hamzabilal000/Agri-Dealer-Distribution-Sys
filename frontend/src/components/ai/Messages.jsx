import { useEffect, useState } from 'react'
import { HiOutlinePhotograph } from 'react-icons/hi'
import AiFace from './AiFace.jsx'

const THINKING = ['Dekh raha hoon', 'Soch raha hoon', 'Bas thora sa aur']
const THINKING_PHOTO = ['Photo dekh raha hoon', 'Pattay ko ghaur se dekh raha hoon', 'Bas thora sa aur']

// A new answer comes word by word. Only the light of a word changes, never its place, so Urdu keeps its order.
export function Words({ text = '', fresh }) {
  const [animate] = useState(fresh) // stays as it was when the message came
  if (!animate) return text
  const parts = text.split(/(\s+)/)
  const step = Math.min(35, 900 / parts.length)
  return parts.map((part, i) => (part.trim() ? <span key={i} className="ai-word" style={{ animationDelay: `${Math.round(i * step)}ms` }}>{part}</span> : part))
}

export function UserBubble({ message: m, dir, scanning }) {
  return (
    <div dir={dir.dir} className={`bubble-user max-w-[85%] rounded-3xl rounded-br-md text-white px-4 py-2.5 text-[15px] ${dir.className}`}>
      {m.image && (
        <span className={`relative block w-fit overflow-hidden rounded-2xl ${m.text ? 'mb-2' : ''} -mx-1.5 mt-0.5 ${scanning ? 'photo-scan' : ''}`}>
          <img src={m.image} alt="Photo you sent" className="max-h-52" />
        </span>
      )}
      {m.hadPhoto && <p className="flex items-center gap-1.5 text-white/80"><HiOutlinePhotograph className="w-4 h-4" /> Photo</p>}
      {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
    </div>
  )
}

export function Thinking({ photo }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setN((i) => Math.min(i + 1, 2)), 4500)
    return () => clearInterval(timer)
  }, [])
  const text = (photo ? THINKING_PHOTO : THINKING)[n]
  return (
    <div role="status" className="animate-fadeInUp flex items-center gap-2.5">
      <AiFace thinking />
      <div className="flex items-center gap-2 rounded-3xl rounded-bl-md bg-white border border-gv-border px-4 py-2.5 text-sm font-medium text-gv-muted shadow-sm">
        <span key={text} className="animate-fadeIn">{text}</span>
        <span aria-hidden="true" className="ai-dots"><i /><i /><i /></span>
      </div>
    </div>
  )
}
