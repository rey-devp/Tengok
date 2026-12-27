export function toPoints(events, mode) {
  if (mode === 'scroll') {
    const points = []
    for (const e of events.slice(0, 300)) {
      const y = Math.min(1, Math.max(0, (e.scrollDepth ?? 0) / 100))
      for (let i = 0; i < 5; i++) points.push({ x: 0.1 + i * 0.2, y, weight: 0.5 })
    }
    return points
  }
  return events.map((e) => {
    const hasDocumentPoint =
      e.pageX != null && e.pageY != null && e.documentW > 0 && e.documentH > 0
    return {
      x: hasDocumentPoint
        ? Math.min(1, Math.max(0, e.pageX / e.documentW))
        : Math.min(1, Math.max(0, e.x / Math.max(e.viewportW, 1))),
      y: hasDocumentPoint
        ? Math.min(1, Math.max(0, e.pageY / e.documentH))
        : Math.min(1, Math.max(0, e.y / Math.max(e.viewportH, 1))),
      weight: mode === 'click' ? 0.7 : 0.35,
    }
  })
}
