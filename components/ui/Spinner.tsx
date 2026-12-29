/** Spinner Gizku: cincin "G" terbuka berputar 0,9 s (kelas `gz-spin`, diam saat reduced motion). */
export function Spinner({ size = 16, color = 'currentColor', className = '' }: { size?: number; color?: string; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={`gz-spin shrink-0 ${className}`} aria-hidden>
      <path d="M19.99 9.09A8.5 8.5 0 1 1 9.09 4.01" stroke={color} strokeWidth={2.6} strokeLinecap="round" fill="none" />
    </svg>
  )
}

const SLICES = [
  { d: 'M12 12L12.00 7.40A4.6 4.6 0 0 1 15.98 14.30z', color: 'var(--logo-protein)', delay: '0ms' },
  { d: 'M12 12L15.98 14.30A4.6 4.6 0 0 1 8.02 14.30z', color: 'var(--logo-carbs)', delay: '200ms' },
  { d: 'M12 12L8.02 14.30A4.6 4.6 0 0 1 12.00 7.40z', color: 'var(--logo-fat)', delay: '400ms' },
]

/** Loader halaman penuh: cincin berputar + tiga potong makro menyala bergantian. */
export function PageLoader({ label, size = 64, hideLabel = false }: { label: string; size?: number; hideLabel?: boolean }) {
  return (
    <div role="progressbar" aria-label={label} className="flex flex-col items-center gap-4">
      <div className="relative" style={{ width: size, height: size }} aria-hidden>
        <svg width={size} height={size} viewBox="0 0 24 24" className="absolute inset-0">
          {SLICES.map(s => (
            <path key={s.d} d={s.d} fill={s.color} className="gz-pulse" style={{ animationDelay: s.delay }} />
          ))}
        </svg>
        <svg width={size} height={size} viewBox="0 0 24 24" className="absolute inset-0 gz-spin">
          <path d="M21.27 9.52A9.6 9.6 0 1 1 15.28 2.98" stroke="var(--color-bg-brand)" strokeWidth={2} strokeLinecap="round" fill="none" />
        </svg>
      </div>
      {!hideLabel && <div className="text-[13px] font-medium text-secondary text-center">{label}</div>}
    </div>
  )
}
