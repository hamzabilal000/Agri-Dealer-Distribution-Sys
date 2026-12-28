// True when the website itself can be reached. Checked before a reload, because reloading
// without internet replaces the open app with the browser's own error page.
export async function siteAnswers() {
  try {
    const res = await fetch('/index.html', { cache: 'no-store', signal: AbortSignal.timeout(10000) })
    return res.ok
  } catch {
    return false
  }
}
