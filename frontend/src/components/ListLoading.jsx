// Grey lines in the shape of a list, shown until the real one is here. The page does not jump when it comes.
export default function ListLoading({ rows = 6 }) {
  return (
    <div role="status" aria-label="Loading" className="bg-white rounded-xl border border-gv-border overflow-hidden">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-4 border-b border-gv-border last:border-0" style={{ opacity: 1 - i * 0.12 }}>
          <span className="skeleton h-4 w-20 sm:w-24" />
          <span className="skeleton h-4 flex-1 max-w-56" />
          <span className="skeleton h-4 w-16 ml-auto" />
          <span className="skeleton h-4 w-16 hidden sm:block" />
        </div>
      ))}
    </div>
  )
}
