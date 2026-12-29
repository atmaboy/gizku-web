'use client'
import { useId, useState } from 'react'
import { Check, Info } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Ikon (i): penjelasan dibuka di tempat, bisa diketuk di HP. */
export function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Penjelasan ${label}`}
        className="inline-flex items-center justify-center w-7 h-7 max-lg:w-11 max-lg:h-11 align-middle rounded-full text-link hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        <Info size={14} aria-hidden />
      </button>
      {open && <span id={id} role="note" className="basis-full block text-sm font-normal text-secondary leading-normal">{children}</span>}
    </>
  )
}

/** Satu langkah di kartu form: centang kalau sudah lengkap. */
export function Step({ n, title, done, last, children }: { n: number; title: string; done: boolean; last?: boolean; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="flex gap-3">
      <div className="flex flex-col items-center shrink-0">
        <span aria-hidden className={cn('w-7 h-7 rounded-full flex items-center justify-center text-sm font-semibold', done ? 'bg-brand text-white' : 'bg-muted text-ink-900')}>
          {done ? <Check size={15} /> : n}
        </span>
        {!last && <span aria-hidden className="w-px flex-1 bg-border mt-1" />}
      </div>
      <div className={cn('flex-1 min-w-0 flex flex-col gap-3', !last && 'pb-5')}>
        <h2 className="text-md font-semibold text-primary leading-7">{title}<span className="sr-only">{done ? ' (lengkap)' : ' (belum lengkap)'}</span></h2>
        {children}
      </div>
    </section>
  )
}

/** Label di kiri (desktop), isian di kanan. */
export function Row({ label, htmlFor, info, children }: { label: string; htmlFor?: string; info?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-1">
      <div className="flex flex-wrap items-center gap-1 self-start lg:pt-2">
        {htmlFor ? <label htmlFor={htmlFor} className="text-base font-semibold text-primary">{label}</label>
          : <span className="text-base font-semibold text-primary">{label}</span>}
        {info && <InfoTip label={label}>{info}</InfoTip>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export const Count = ({ n, max }: { n: number; max: number }) => (
  <p className="text-xs text-secondary tabular-nums text-right mt-1">{n}/{max}</p>
)
