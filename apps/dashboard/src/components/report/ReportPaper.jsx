/**
 * ReportPaper - renders a Tengok Lighthouse report in a light "paper"
 * layout that mirrors the WEB PERFORMANCE REPORT PDF reference.
 */

const RESOURCE_LABELS = {
  document: 'HTML',
  stylesheet: 'CSS',
  script: 'JS',
  image: 'IMG',
  font: 'Font',
  media: 'Media',
  other: 'Others',
  'third-party': 'Third-party',
}

const SEGMENT_COLORS = ['#4b3ff0', '#7c6cf5', '#a99cf9', '#c9c1fb', '#e6e2fd', '#f0eefd']

const METRICS = [
  { key: 'lcp', label: 'Largest Contentful Paint', good: 2500, poor: 4000, unit: 'ms' },
  { key: 'tbt', label: 'Total Blocking Time', good: 200, poor: 600, unit: 'ms' },
  { key: 'cls', label: 'Cumulative Layout Shift', good: 0.1, poor: 0.25, unit: 'score' },
  { key: 'fcp', label: 'First Contentful Paint', good: 1800, poor: 3000, unit: 'ms' },
  { key: 'speedIndex', label: 'Speed Index', good: 3400, poor: 5800, unit: 'ms' },
  { key: 'ttfb', label: 'First Byte', good: 800, poor: 1800, unit: 'ms' },
  { key: 'startRender', label: 'Start Render', plain: true, unit: 'ms' },
  { key: 'visuallyComplete', label: 'Visually Complete', plain: true, unit: 'ms' },
]

const SCORE_LABELS = [
  ['performance', 'Performance'],
  ['accessibility', 'Accessibility'],
  ['bestPractices', 'Best practices'],
  ['seo', 'SEO'],
]

function scoreColor(score) {
  if (score == null) return '#6b7280'
  if (score >= 90) return '#0c7a43'
  if (score >= 50) return '#b26a00'
  return '#c0392b'
}

function fmtBytes(bytes) {
  if (bytes == null) return '—'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(2)} kB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

function fmtMs(ms) {
  if (ms == null) return '—'
  const abs = Math.abs(ms)
  const sign = ms < 0 ? '-' : ''
  if (abs < 1000) return `${sign}${Math.round(abs)}ms`
  return `${sign}${(abs / 1000).toFixed(2)}s`
}

function fmtValue(def, value) {
  if (value == null) return '—'
  if (def.unit === 'score') return value.toFixed(2)
  if (def.unit === 'ms') return fmtMs(value)
  return String(value)
}

function deltaText(def, value) {
  if (value == null || def.plain) return null
  const diff = value - def.good
  if (diff <= 0) {
    return `${def.unit === 'score' ? diff.toFixed(2) : fmtMs(diff)} below recommended threshold`
  }
  return `+${def.unit === 'score' ? diff.toFixed(2) : fmtMs(diff)} above recommended threshold`
}

function markerPosition(def, value) {
  if (value == null) return null
  if (value <= def.good) return Math.max(2, (value / def.good) * 40)
  if (value <= def.poor) return 40 + ((value - def.good) / (def.poor - def.good)) * 30
  return Math.min(98, 70 + ((value - def.poor) / def.poor) * 30)
}

function stripLinks(text = '') {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
}

function Section({ title, children }) {
  return (
    <section className="mt-6">
      {title && (
        <h2 className="mb-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6b7280]">
          {title}
        </h2>
      )}
      {children}
    </section>
  )
}

function ThresholdBar({ def, value }) {
  const pos = markerPosition(def, value)
  return (
    <div className="relative mt-2 h-[3px] w-full rounded-full bg-gradient-to-r from-[#16a34a] via-[#f5a623] to-[#e5484d]">
      {pos != null && (
        <span
          className="absolute top-1/2 size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#1f2430]"
          style={{ left: `${pos}%` }}
        />
      )}
    </div>
  )
}

function MetricCard({ def, value }) {
  const off = value != null && !def.plain && value > def.good
  return (
    <div className="rounded border border-[#e5e5ea] p-4">
      <p className="text-[10px] text-[#4b5563]">{def.label}</p>
      <p
        className="mt-1 text-[20px] font-bold leading-none"
        style={{ color: off ? '#b26a00' : '#1f2430' }}
      >
        {fmtValue(def, value)}
      </p>
      {!def.plain && <ThresholdBar def={def} value={value} />}
      <p className="mt-2 h-3 text-[9px] leading-tight text-[#9ca3af]">{deltaText(def, value)}</p>
    </div>
  )
}

function AuditItem({ audit }) {
  const badge = audit.savingsMs
    ? `Est savings of ${fmtMs(audit.savingsMs)}`
    : audit.savingsBytes
      ? `Est savings of ${fmtBytes(audit.savingsBytes)}`
      : audit.displayValue
  const dot = audit.score != null && audit.score < 0.5 ? 'bg-[#e5484d]' : 'bg-[#f5a623]'
  return (
    <div className="flex items-start justify-between gap-4 rounded border border-[#e5e5ea] px-4 py-3">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[11px] font-semibold text-[#1f2430]">
          <span className={`size-1.5 shrink-0 rounded-full ${dot}`} />
          {audit.title}
        </p>
        <p className="mt-1 line-clamp-3 text-[9.5px] leading-relaxed text-[#6b7280]">
          {stripLinks(audit.description)}
        </p>
      </div>
      {badge && (
        <span className="shrink-0 whitespace-nowrap rounded-full border border-[#f0a35e] px-2 py-0.5 text-[9px] font-medium text-[#c66a00]">
          {badge}
        </span>
      )}
    </div>
  )
}

function CategoryBlock({ label, score, audits }) {
  const groups = new Map()
  for (const audit of audits) {
    const key = audit.group ?? 'other'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(audit)
  }
  const groupLabel = (key) =>
    key === 'insights' ? 'Insights' : key === 'diagnostics' ? 'Diagnostics' : key

  return (
    <div className="mt-4 first:mt-0">
      <div className="flex items-center gap-3 rounded border border-[#e5e5ea] px-4 py-3">
        <p className="text-[22px] font-bold leading-none" style={{ color: scoreColor(score) }}>
          {score ?? '–'}%
        </p>
        <p className="text-[11px] text-[#4b5563]">{label}</p>
      </div>
      {[...groups.entries()].map(([group, items]) => (
        <div key={group} className="mt-3">
          <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#6b7280]">
            {groupLabel(group)}
          </p>
          <div className="space-y-2">
            {items.map((audit) => (
              <AuditItem key={audit.id} audit={audit} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export default function ReportPaper({ report }) {
  const scores = report.scores ?? {}
  const metrics = report.metrics ?? {}
  const weight = report.pageWeight ?? { total: 0, items: [] }
  const audits = Array.isArray(report.audits) ? report.audits : []

  const weightItems = weight.items
    .filter((item) => item.size > 0)
    .sort((a, b) => b.size - a.size)
  const weightTotal = weight.total || weightItems.reduce((a, item) => a + item.size, 0)

  const domain = (() => {
    try {
      return new URL(report.url).hostname
    } catch {
      return report.url
    }
  })()

  const date = new Date(report.createdAt).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })

  const byCategory = (cat) => audits.filter((a) => a.category === cat)

  return (
    <article className="report-paper mx-auto max-w-[860px] overflow-hidden rounded-lg bg-white text-[#1f2430] shadow-2xl shadow-black/40">
      {/* Header bar */}
      <div className="flex items-center justify-between bg-[#5a4ff3] px-8 py-3 text-white">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em]">
          Web Performance Report
        </p>
        <p className="text-[10px] font-medium">{domain}</p>
      </div>

      <div className="px-8 py-6">
        {/* Meta */}
        <div className="border-b border-[#e5e5ea] pb-4">
          <p className="break-all text-[15px] font-bold">{report.url}</p>
          <p className="mt-1 text-[10px] text-[#6b7280]">
            {date} · {report.device === 'mobile' ? 'Mobile' : 'Desktop'} · Local · Simulated
            throttling
          </p>
        </div>

        {/* Audit scores */}
        <Section title="Audit Scores">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {SCORE_LABELS.map(([key, label]) => (
              <div key={key} className="rounded border border-[#e5e5ea] p-4">
                <p
                  className="text-[26px] font-bold leading-none"
                  style={{ color: scoreColor(scores[key]) }}
                >
                  {scores[key] ?? '–'}%
                </p>
                <p className="mt-1.5 text-[11px] text-[#4b5563]">{label}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* Performance metrics */}
        <Section title="Performance Metrics">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {METRICS.map((def) => (
              <MetricCard key={def.key} def={def} value={metrics[def.key]} />
            ))}
          </div>
        </Section>

        {/* Page weight */}
        <Section>
          <div className="rounded border border-[#e5e5ea] p-4">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6b7280]">
                Page weight
              </p>
              <p className="text-[18px] font-bold">{fmtBytes(weightTotal)}</p>
            </div>
            <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-[#f0eefd]">
              {weightItems.map((item, i) => (
                <div
                  key={item.type}
                  style={{
                    width: `${(item.size / Math.max(weightTotal, 1)) * 100}%`,
                    background: SEGMENT_COLORS[i % SEGMENT_COLORS.length],
                  }}
                  title={`${RESOURCE_LABELS[item.type] ?? item.type}: ${fmtBytes(item.size)}`}
                />
              ))}
            </div>
            <div className="mt-3 space-y-1.5">
              {weightItems.map((item, i) => (
                <div
                  key={item.type}
                  className="flex items-center justify-between text-[11px]"
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="size-2 rounded-sm"
                      style={{ background: SEGMENT_COLORS[i % SEGMENT_COLORS.length] }}
                    />
                    {RESOURCE_LABELS[item.type] ?? item.type}
                  </span>
                  <span className="text-[#4b5563]">
                    {fmtBytes(item.size)}
                    <span className="ml-3 inline-block w-8 text-right">
                      {Math.round((item.size / Math.max(weightTotal, 1)) * 100)}%
                    </span>
                  </span>
                </div>
              ))}
              {weightItems.length === 0 && (
                <p className="text-[11px] text-[#9ca3af]">Tidak ada data resource.</p>
              )}
            </div>
          </div>
        </Section>

        {/* Analyze performance issues */}
        <Section title="Analyze Performance Issues">
          <CategoryBlock
            label="Performance"
            score={scores.performance}
            audits={byCategory('performance')}
          />
          <CategoryBlock
            label="Accessibility"
            score={scores.accessibility}
            audits={byCategory('accessibility')}
          />
          <CategoryBlock label="Best practices" score={scores.bestPractices} audits={byCategory('best-practices')} />
          <CategoryBlock label="SEO" score={scores.seo} audits={byCategory('seo')} />
        </Section>

        {/* Footer */}
        <footer className="mt-8 flex items-center justify-between border-t border-[#e5e5ea] pt-3 text-[9px] text-[#9ca3af]">
          <span>
            Tengok · {domain} · {date}
          </span>
          <span className="font-semibold">Tengok</span>
        </footer>
      </div>
    </article>
  )
}
