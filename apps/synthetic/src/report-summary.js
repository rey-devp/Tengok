/**
 * Curates a raw Lighthouse LHR into the compact shapes stored in
 * lighthouse_reports. Pure functions - no browser or DB dependencies,
 * so they are unit-testable with a fixture.
 */

const CURATED_AUDITS = [
  'uses-http2',
  'render-blocking-resources',
  'forced-reflow-insight',
  'lcp-discovery-insight',
  'network-dependency-tree-insight',
  'uses-long-cache-ttl',
  'image-delivery-insight',
  'unused-javascript',
  'user-timings',
  'non-composited-animations',
  'color-contrast',
]

function toPercent(score) {
  return score == null ? null : Math.round(score * 100)
}

export function curateAudits(lhr) {
  const meta = new Map()
  for (const [category, cat] of Object.entries(lhr.categories ?? {})) {
    for (const ref of cat.auditRefs ?? []) {
      meta.set(ref.id, { category, group: ref.group ?? null, weight: ref.weight ?? 0 })
    }
  }

  const items = []
  for (const id of CURATED_AUDITS) {
    const audit = lhr.audits?.[id]
    if (!audit) continue
    const m = meta.get(id) ?? {}
    const savingsMs = audit.details?.overallSavingsMs
    const savingsBytes = audit.details?.overallSavingsBytes
    items.push({
      id,
      category: m.category ?? null,
      group: m.group ?? null,
      title: audit.title ?? id,
      description: audit.description ?? '',
      score: audit.score ?? null,
      displayValue: audit.displayValue ?? null,
      savingsMs: typeof savingsMs === 'number' ? Math.round(savingsMs) : null,
      savingsBytes: typeof savingsBytes === 'number' ? Math.round(savingsBytes) : null,
    })
  }
  return items
}

export function summarize(lhr) {
  const metrics = lhr.audits?.metrics?.details?.items?.[0] ?? {}
  const weight = lhr.audits?.['resource-summary']?.details?.items ?? []
  return {
    url: lhr.finalDisplayedUrl ?? lhr.finalUrl ?? lhr.requestedUrl,
    fetchTime: lhr.fetchTime,
    lighthouseVersion: lhr.lighthouseVersion,
    scores: {
      performance: toPercent(lhr.categories?.performance?.score),
      accessibility: toPercent(lhr.categories?.accessibility?.score),
      bestPractices: toPercent(lhr.categories?.['best-practices']?.score),
      seo: toPercent(lhr.categories?.seo?.score),
    },
    metrics: {
      lcp: metrics.largestContentfulPaint ?? null,
      tbt: metrics.totalBlockingTime ?? null,
      cls: metrics.cumulativeLayoutShift ?? null,
      fcp: metrics.firstContentfulPaint ?? null,
      speedIndex: metrics.speedIndex ?? null,
      ttfb: lhr.audits?.['server-response-time']?.numericValue ?? metrics.serverResponseTime ?? null,
      startRender: metrics.observedFirstVisualChange ?? null,
      visuallyComplete: metrics.observedLastVisualChange ?? null,
    },
    pageWeight: {
      total:
        weight.find((w) => w.resourceType === 'total')?.transferSize ??
        weight.reduce((a, w) => a + (w.transferSize ?? 0), 0),
      items: weight
        .filter((w) => w.resourceType !== 'total')
        .map((w) => ({ type: w.resourceType, size: w.transferSize ?? 0 })),
    },
    audits: curateAudits(lhr),
  }
}
