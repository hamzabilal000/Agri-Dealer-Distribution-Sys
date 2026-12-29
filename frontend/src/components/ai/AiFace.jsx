// The small plant that answers in AI Help. Its leaves move slowly, and a ring turns around it while it thinks.
export default function AiFace({ size = 36, thinking = false }) {
  return (
    <span aria-hidden="true" className={`ai-face ${thinking ? 'ai-face-thinking' : ''}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 40 40" fill="none">
        <path d="M20 33V19" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        <path className="ai-leaf ai-leaf-left" d="M20 23C12 23 8 18 8 11c8 0 12 5 12 12Z" fill="#fff" />
        <path className="ai-leaf ai-leaf-right" d="M20 19c0-7 4-11 12-11 0 7-4 11-12 11Z" fill="#c9f2d9" />
      </svg>
    </span>
  )
}
