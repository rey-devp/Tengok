export function timeAgo(input) {
  const date = new Date(input)
  if (Number.isNaN(date.getTime())) return '—'
  const seconds = Math.max(1, Math.round((Date.now() - date.getTime()) / 1000))
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.round(hours / 24)}d ago`
}

export function rangeFrom(range) {
  const days = range === '24h' ? 1 : range === '7d' ? 7 : 30
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toISOString()
}
