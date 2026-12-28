// Keeps the open AI Help chat on this device for 12 hours, so a refresh does not lose it. Never a photo.
// Each browser tab has its own copy, so two open tabs do not overwrite each other.
// Every function is safe when the browser refuses to store: AI Help then works without it.
const PREFIX = 'aiChat:'
const TAB = 'aiChatTab'
const KEEP = 12 * 60 * 60 * 1000

const LOST = 'Jawab poora nahi aaya. Dobara koshish karein.'
const LOST_PHOTO = 'Jawab poora nahi aaya. Photo dobara bhejein.'

const keys = () => Object.keys(localStorage).filter((k) => k.startsWith(PREFIX))

function read(key) {
  try {
    const chat = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(chat?.messages) && Date.now() - chat.savedAt < KEEP) return chat
  } catch { /* not readable, so it goes */ }
  localStorage.removeItem(key)
  return null
}

// This tab's own chat. A new tab, or the app opened again, starts from the newest chat.
export function loadChat(branchId, newId) {
  try {
    const all = Object.fromEntries(keys().map((k) => [k, read(k)]).filter(([, chat]) => chat))
    const tab = sessionStorage.getItem(TAB)
    let chat = all[PREFIX + tab]
    if (!tab) {
      const id = newId()
      sessionStorage.setItem(TAB, id)
      chat = Object.values(all).sort((a, b) => b.savedAt - a.savedAt)[0]
      if (chat) localStorage.setItem(PREFIX + id, JSON.stringify(chat))
    }
    // Another branch has other products, so its cards must not be confirmed here
    return chat && chat.branchId === branchId ? { ...chat, messages: afterRefresh(chat.messages, chat.asking) } : null
  } catch {
    return null
  }
}

function afterRefresh(messages, asking) {
  const back = messages.map((m) => (m.actions ? {
    // Nobody knows if this one was saved. It must not show as saved, and Confirm is safe to press again.
    ...m, actions: m.actions.map((a) => (a.status === 'saving' ? { ...a, status: undefined, unsure: true } : a)),
  } : m))
  // The page was refreshed before the answer came
  if (asking) back.push({ id: Math.max(0, ...back.map((m) => m.id)) + 1, role: 'assistant', failed: true, text: asking.image ? LOST_PHOTO : LOST, retry: asking.image ? null : asking })
  return back
}

export function saveChat({ messages, asking, ...chat }) {
  try {
    const key = PREFIX + sessionStorage.getItem(TAB)
    // After logout nothing may be written any more
    if (!messages.length || !localStorage.getItem('token')) return localStorage.removeItem(key)
    const noPhoto = ({ image, ...rest }) => (image ? { ...rest, hadPhoto: true } : rest)
    try {
      localStorage.setItem(key, JSON.stringify({
        ...chat, savedAt: Date.now(),
        asking: asking && { ...asking, image: Boolean(asking.image) },
        messages: messages.map((m) => (m.retry ? { ...noPhoto(m), retry: m.retry.image ? null : m.retry } : noPhoto(m))),
      }))
    } catch {
      localStorage.removeItem(key) // full: no chat is better than an old one
    }
  } catch { /* storage is blocked */ }
}

// "New chat": also the copies of the same chat in other tabs
export function dropChat(chatId) {
  try { keys().forEach((k) => { if (read(k)?.chatId === chatId) localStorage.removeItem(k) }) } catch { /* storage is blocked */ }
}

// Logout: nothing stays on this device
export function dropAllChats() {
  try { keys().forEach((k) => localStorage.removeItem(k)) } catch { /* storage is blocked */ }
}
