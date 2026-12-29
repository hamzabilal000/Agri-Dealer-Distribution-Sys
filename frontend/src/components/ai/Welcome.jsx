import { HiOutlineCamera, HiOutlinePhotograph, HiOutlineDocumentText, HiOutlineUsers, HiOutlineChartBar } from 'react-icons/hi'
import { TbBug } from 'react-icons/tb'
import AiFace from './AiFace.jsx'

const TASKS = [
  { icon: TbBug, title: 'Fasal ka masla', urdu: 'فصل کا مسئلہ', send: 'Fasal ka masla', color: 'bg-amber-100 text-amber-700', edge: 'hover:border-amber-300' },
  { icon: HiOutlineDocumentText, title: 'Bill banana hai', urdu: 'بل بنانا ہے', type: '2 botal Acephate ka bill banao', color: 'bg-emerald-100 text-emerald-700', edge: 'hover:border-emerald-300' },
  { icon: HiOutlineUsers, title: 'Udhar kis ne dena hai?', urdu: 'ادھار کس نے دینا ہے؟', send: 'Sab ka udhaar dikhao', color: 'bg-rose-100 text-rose-700', edge: 'hover:border-rose-300' },
  { icon: HiOutlineChartBar, title: 'Aaj ki sale', urdu: 'آج کی سیل', send: 'Aaj ki sale', color: 'bg-sky-100 text-sky-700', edge: 'hover:border-sky-300' },
]

// A sick leaf under the scanner, to show what a photo is good for
function Leaf() {
  return (
    <div aria-hidden="true" className="leaf-scan">
      <svg viewBox="0 0 120 120" fill="none">
        <path d="M22 98C14 52 42 20 102 18c2 58-30 88-72 76" fill="#5fcf8f" />
        <path d="M22 98C40 66 64 42 102 18c2 58-30 88-72 76" fill="#46b97a" />
        <path d="M14 108C34 72 62 44 96 24" stroke="#e7fbef" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M37 77 35 54M52 61 51 38M68 47l1-19M37 77l24 3M52 61l27 3M68 47l25 1" stroke="#e7fbef" strokeOpacity=".7" strokeWidth="1.8" strokeLinecap="round" />
        <g className="leaf-spots"><circle cx="45" cy="50" r="5.5" /><circle cx="72" cy="70" r="7" /><circle cx="83" cy="38" r="4.5" /><circle cx="54" cy="86" r="4" /></g>
      </svg>
    </div>
  )
}

export default function Welcome({ busy, onCamera, onGallery, onAsk, onType }) {
  return (
    <div className="m-auto w-full max-w-3xl py-1">
      <div className="ai-hello flex items-center justify-center gap-3 sm:gap-4 mb-4 sm:mb-5">
        <AiFace size={52} />
        <div>
          <h2 className="text-lg sm:text-2xl font-black text-gv-text leading-tight">Assalam-o-Alaikum! <span className="block sm:inline">Kya madad chahiye?</span></h2>
          <p className="font-urdu text-xs sm:text-sm text-gv-muted text-start" dir="rtl" lang="ur">اردو، رومن اردو یا انگریزی، جیسے آسان لگے ویسے لکھیں</p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-3 rise-each">
        <section className="photo-card">
          <div className="relative z-10 min-w-0 flex-1 flex flex-col justify-between gap-3">
            <div>
              <h3 className="text-lg sm:text-xl font-black leading-tight">Pattay ki photo dein</h3>
              <p className="font-urdu text-sm text-white/80" dir="rtl" lang="ur"><span className="block text-left">پتے کی تصویر سے مسئلہ پہچانیں</span></p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={onCamera} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-bold text-gv-primary whitespace-nowrap hover:bg-emerald-50 disabled:opacity-60"><HiOutlineCamera className="w-5 h-5" /> Photo khenchein</button>
              <button type="button" disabled={busy} onClick={onGallery} className="inline-flex items-center gap-2 rounded-full border border-white/50 px-4 py-2.5 text-sm font-bold text-white whitespace-nowrap hover:bg-white/15 disabled:opacity-60"><HiOutlinePhotograph className="w-5 h-5" /> Photo chunein</button>
            </div>
          </div>
          <Leaf />
        </section>

        <div className="grid grid-cols-2 gap-3 rise-each">
          {TASKS.map((s) => (
            <button key={s.title} type="button" disabled={busy} onClick={() => (s.type ? onType(s.type) : onAsk(s.send))}
              className={`task-card lift group flex flex-col items-start gap-2 rounded-2xl border border-gv-border bg-white p-3 text-start ${s.edge}`}>
              <span className={`task-icon flex items-center justify-center w-9 h-9 rounded-xl ${s.color}`}><s.icon className="w-5 h-5" /></span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-gv-text leading-tight">{s.title}</span>
                <span className="font-urdu block text-xs text-gv-muted" dir="rtl" lang="ur"><span className="block text-left">{s.urdu}</span></span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
