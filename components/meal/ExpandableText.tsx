'use client'

import { useEffect, useRef, useState } from 'react'
import { IconChevronDown } from '@/components/ui/icons'

/** Teks dari AI bisa panjang: dipotong `lines` baris, sisanya dibuka lewat panah. */
export default function ExpandableText({ text, lines, className = '', iconColor = 'var(--color-text-link)', label }: {
  text: string
  lines: 1 | 2
  className?: string
  iconColor?: string
  /** Nama tombol untuk pembaca layar. */
  label?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [clipped, setClipped] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || expanded) return
    const check = () => setClipped(el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [text, expanded])

  const clamp = expanded ? '' : lines === 1 ? 'truncate' : 'line-clamp-2'
  return (
    <button
      type="button"
      onClick={() => setExpanded(v => !v)}
      disabled={!clipped && !expanded}
      aria-expanded={clipped || expanded ? expanded : undefined}
      aria-label={label && (clipped || expanded) ? `${label}: ${text}` : undefined}
      className={`w-full flex items-center gap-2.5 min-h-11 text-left enabled:cursor-pointer ${className}`}
    >
      <span ref={ref} className={`flex-1 min-w-0 break-words ${clamp}`}>{text}</span>
      {(clipped || expanded) && (
        <IconChevronDown size={14} color={iconColor} className={`shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
      )}
    </button>
  )
}
