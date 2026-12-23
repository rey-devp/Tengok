import Card from './Card'

const tones = {
  up: 'text-lime',
  down: 'text-danger',
  warn: 'text-amber',
  muted: 'text-muted',
}

export default function StatCard({
  label,
  value,
  hint,
  hintTone = 'muted',
  icon: Icon,
  iconClass = 'bg-brand/15 text-brand',
}) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{label}</p>
        {Icon && (
          <span className={`grid size-6 place-items-center rounded-md ${iconClass}`}>
            <Icon size={13} />
          </span>
        )}
      </div>
      <p className="mt-2 text-[22px] font-bold tabular-nums tracking-tight">{value}</p>
      {hint && <p className={`mt-0.5 text-[11px] ${tones[hintTone]}`}>{hint}</p>}
    </Card>
  )
}
