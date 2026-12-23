const statusMap = {
  up: { label: 'Up', cls: 'border-lime/30 bg-lime/10 text-lime', dot: 'bg-lime' },
  degraded: { label: 'Degraded', cls: 'border-amber/30 bg-amber/10 text-amber', dot: 'bg-amber' },
  down: { label: 'Down', cls: 'border-danger/30 bg-danger/10 text-danger', dot: 'bg-danger' },
  paused: { label: 'Paused', cls: 'border-line bg-white/5 text-muted', dot: 'bg-muted' },
}

export default function StatusPill({ status = 'up', label }) {
  const s = statusMap[status] ?? statusMap.up
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${s.cls}`}
    >
      <span className={`size-1.5 rounded-full ${s.dot}`} />
      {label ?? s.label}
    </span>
  )
}
