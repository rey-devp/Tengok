const variants = {
  primary: 'border border-brand bg-brand text-white hover:bg-brand/85',
  outline: 'border border-line bg-surface text-ink hover:border-muted/50',
  ghost: 'border border-transparent text-muted hover:bg-white/5 hover:text-ink',
  danger: 'border border-danger/40 bg-danger/10 text-danger hover:bg-danger/20',
}

const sizes = {
  sm: 'px-2.5 py-1 text-[12px]',
  md: 'px-3 py-1.5 text-[13px]',
}

export default function Button({
  as: As = 'button',
  variant = 'primary',
  size = 'md',
  className = '',
  type,
  ...props
}) {
  return (
    <As
      className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors ${sizes[size]} ${variants[variant]} ${className}`}
      {...(As === 'button' ? { type: type ?? 'button' } : {})}
      {...props}
    />
  )
}
