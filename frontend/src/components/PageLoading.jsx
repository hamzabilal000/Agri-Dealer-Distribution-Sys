// Shown in the page area while a page file is loading
export default function PageLoading() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse space-y-4">
      <div className="h-8 w-40 rounded-lg bg-gv-border" />
      <div className="h-24 rounded-2xl bg-gv-border/60" />
      <div className="h-64 rounded-2xl bg-gv-border/60" />
    </div>
  )
}
