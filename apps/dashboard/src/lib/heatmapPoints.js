export function toPoints(events, mode) {
  if (mode === 'scroll') {
    const points = []
    for (const e of events.slice(0, 300)) {
      if (e.scrollDepth == null || !Number.isFinite(e.scrollDepth)) continue
      const y = Math.min(1, Math.max(0, e.scrollDepth / 100))
      for (let i = 0; i < 5; i++) points.push({ x: 0.1 + i * 0.2, y, weight: 0.5 })
    }
    return points
  }
  return events
    .map((e) => {
      const hasDocumentPoint =
        e.pageX != null &&
        e.pageY != null &&
        e.documentW > 0 &&
        e.documentH > 0 &&
        Number.isFinite(e.pageX) &&
        Number.isFinite(e.pageY)
      const hasViewportPoint = e.x != null && e.y != null && e.viewportW > 0 && e.viewportH > 0
      if (!hasDocumentPoint && !hasViewportPoint) return null
      return {
        x: hasDocumentPoint
          ? Math.min(1, Math.max(0, e.pageX / e.documentW))
          : Math.min(1, Math.max(0, e.x / e.viewportW)),
        y: hasDocumentPoint
          ? Math.min(1, Math.max(0, e.pageY / e.documentH))
          : Math.min(1, Math.max(0, e.y / e.viewportH)),
        // Same weight across modes: density differences come from how many
        // points share an area, not from per-mode multipliers.
        weight: 0.7,
      }
    })
    .filter(Boolean)
}
