export default function Logo({ size = 'md' }) {
  const box = size === 'lg' ? 'size-11 rounded-xl' : 'size-7 rounded-md'
  const svg = size === 'lg' ? 26 : 16
  return (
    <span
      className={`grid shrink-0 place-items-center bg-brand/15 ring-1 ring-brand/40 ${box}`}
    >
      <svg width={svg} height={svg} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z"
          stroke="#7553FF"
          strokeWidth="2"
        />
        <circle cx="12" cy="12" r="2.6" fill="#FF45A8" />
      </svg>
    </span>
  )
}
