const tones = {
  default: 'border-line bg-white/5 text-muted',
  brand: 'border-brand/40 bg-brand/10 text-brand',
  lime: 'border-lime/30 bg-lime/10 text-lime',
  amber: 'border-amber/30 bg-amber/10 text-amber',
  pink: 'border-pink/30 bg-pink/10 text-pink',
  danger: 'border-danger/30 bg-danger/10 text-danger',
}

export default function Badge({ children, tone = 'default', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
