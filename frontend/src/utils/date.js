// 28 Dec 2026. 12/1/2026 can be read as 1 December or 12 January.
const DAY = { day: 'numeric', month: 'short', year: 'numeric' }
const TIME = { ...DAY, hour: 'numeric', minute: '2-digit', hour12: true }

export const showDate = (value) => (value ? new Date(value).toLocaleDateString('en-GB', DAY) : '—')
export const showDateTime = (value) => (value ? new Date(value).toLocaleString('en-GB', TIME) : '—')
