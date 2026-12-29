'use client'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type SegmentOption<T extends string> = { value: T; label: React.ReactNode; icon?: LucideIcon; disabled?: boolean }

export default function SegmentedControl<T extends string>({ options, value, onChange, className, ariaLabel, size = 'md', mobileGrid = true }: {
  options: SegmentOption<T>[]; value: T; onChange: (v: T) => void; className?: string; ariaLabel?: string; size?: 'sm' | 'md'; mobileGrid?: boolean
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn('inline-flex flex-wrap self-start max-w-full gap-0.5 p-0.5 bg-muted rounded-md', mobileGrid && 'max-lg:grid max-lg:grid-cols-2 max-lg:w-full', className)}
    >
      {options.map(o => {
        const active = o.value === value
        const Icon = o.icon
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-sm font-semibold whitespace-nowrap transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 disabled:cursor-not-allowed',
              size === 'sm' ? 'min-h-8 px-2.5 text-sm' : 'min-h-[34px] px-3.5 text-base',
              'max-lg:min-h-11 max-lg:text-[15px] max-lg:px-3',
              active ? 'bg-brand text-white' : 'text-ink-900 hover:bg-surface',
            )}
          >
            {Icon && <Icon size={16} aria-hidden />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
