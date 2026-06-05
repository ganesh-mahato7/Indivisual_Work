export const formatTime = (date) => {
  if (!date) return ''
  return new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export const formatDate = (date) => {
  if (!date) return ''
  const d    = new Date(date)
  const now  = new Date()
  const diff = now - d
  if (diff < 60_000)         return 'Just now'
  if (diff < 3_600_000)      return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000)     return formatTime(d)
  if (diff < 7 * 86_400_000) return d.toLocaleDateString([], { weekday: 'short' })
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

export const formatDividerDate = (date) => {
  if (!date) return ''
  const d    = new Date(date)
  const now  = new Date()
  const diff = now - d
  if (diff < 86_400_000)     return 'Today'
  if (diff < 2 * 86_400_000) return 'Yesterday'
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })
}

export const isSameDay = (a, b) => {
  const da = new Date(a), db = new Date(b)
  return da.getFullYear() === db.getFullYear() &&
         da.getMonth()    === db.getMonth()    &&
         da.getDate()     === db.getDate()
}