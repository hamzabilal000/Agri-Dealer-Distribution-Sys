import ListLoading from './ListLoading.jsx'

// Shown in the page area while a page file is loading
export default function PageLoading() {
  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="space-y-2"><div className="skeleton h-7 w-44" /><div className="skeleton h-4 w-60" /></div>
      <ListLoading />
    </div>
  )
}
