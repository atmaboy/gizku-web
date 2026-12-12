import { GIZKU_ICONS, type GizkuIconName } from '@/lib/icons/gizku-icons'

export type { GizkuIconName } from '@/lib/icons/gizku-icons'

/**
 * Ikon Gizku gaya B (solid flat): grid 24, satu path terisi (evenodd). Ukuran desain 16/20/24/28.
 * Tanpa `title` ikon dianggap dekoratif (aria-hidden).
 */
export function GizkuIcon({
  name,
  size = 24,
  color = 'currentColor',
  title,
  className,
  style,
}: {
  name: GizkuIconName
  size?: number
  color?: string
  title?: string
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      style={style}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <path d={GIZKU_ICONS[name]} fill={color} fillRule="evenodd" />
    </svg>
  )
}
