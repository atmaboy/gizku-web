'use client'
import { AtSign, Copy, Mail, X } from 'lucide-react'
import { SegmentedControl } from '@/components/admin/ui'
import { cn } from '@/lib/utils'
import { DUPLICATE_OPTIONS } from './constants'
import { Step } from './parts'
import type { BlastForm } from './useBlastForm'

function Duplicate({ f }: { f: BlastForm }) {
  const d = f.duplicate!
  return (
    <div className="rounded-sm border border-border bg-success-tint px-3.5 py-3">
      <p className="text-base text-primary flex items-start gap-2">
        <Copy size={16} className="text-brand mt-0.5 shrink-0" aria-hidden />
        <span>Penerima dari batch <strong className="font-semibold">{d.name}</strong></span>
      </p>
      <div role="radiogroup" aria-label="Penerima duplikat" className="mt-3 flex flex-col gap-2">
        {DUPLICATE_OPTIONS.map(o => {
          const n = d.counts[o.value]
          const active = d.mode === o.value
          return (
            <label key={o.value} className={cn('flex gap-2.5 rounded-sm px-3 py-2.5 bg-surface border',
              n === 0 ? 'opacity-50 cursor-not-allowed border-border' : active ? 'border-2 border-brand cursor-pointer' : 'border-border-strong cursor-pointer hover:bg-muted')}>
              <input type="radio" name="duplicate-mode" value={o.value} checked={active} disabled={n === 0}
                onChange={() => f.setDuplicate({ ...d, mode: o.value })} className="mt-1 accent-[var(--green-700)]" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-base font-semibold text-primary">{o.label}</span>
                  <span className="text-sm font-semibold text-primary tabular-nums">{n}</span>
                </span>
                <span className="block text-sm text-secondary leading-normal">{o.hint}</span>
              </span>
            </label>
          )
        })}
      </div>
      <p className="text-sm text-secondary mt-2.5">
        {d.counts.only_failed} dari {d.counts.all} penerima gagal di batch asal.{' '}
        <button type="button" onClick={() => f.setDuplicate(null)} className="font-semibold text-link underline">Pilih target lain</button>
      </p>
    </div>
  )
}

export default function RecipientStep({ f, n }: { f: BlastForm; n: number }) {
  const { usernames, maxTargets, isEmail, channel, estimate } = f
  const full = usernames.length >= maxTargets
  const Icon = isEmail ? Mail : AtSign
  const allLabel = channel === 'telegram' ? 'user bot' : isEmail ? 'user dengan email' : 'user terdaftar'

  return (
    <Step n={n} title="Penerima" done={f.dupActive ? f.dupCount > 0 : f.targetType === 'all' || usernames.length > 0}>
      {f.dupActive ? <Duplicate f={f} /> : <>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <SegmentedControl<'all' | 'specific'>
            ariaLabel="Target penerima" mobileGrid={false} value={f.targetType} onChange={f.setTargetType}
            options={[{ value: 'all', label: 'Semua' }, { value: 'specific', label: 'Tertentu' }]}
          />
          <p id="blast-target-help" className={cn('text-sm', f.targetType === 'specific' && full ? 'text-ink-900 font-medium' : 'text-secondary')}>
            {f.targetType === 'all'
              ? estimate ? `${estimate.targeted} ${allLabel}${channel === 'telegram' ? ', terhubung akun Gizku atau belum' : ''}${estimate.skipped ? `, ${estimate.skipped} dilewati karena berhenti menerima email` : ''}` : 'Menghitung…'
              : `${usernames.length}/${maxTargets}, ${full ? 'maksimum per batch tercapai' : 'tekan Enter untuk menambah'}`}
          </p>
        </div>
        {f.targetType === 'specific' && (
          <div className="relative">
            <label htmlFor="blast-target" className="sr-only">{isEmail ? 'Alamat email penerima' : channel === 'telegram' ? 'Username Telegram penerima' : 'Username penerima'}</label>
            <div className="flex flex-wrap items-center gap-1.5 min-h-[38px] max-lg:min-h-11 rounded-sm border border-border-strong bg-surface px-2 py-1 focus-within:ring-2 focus-within:ring-blue-600">
              <Icon size={15} className="text-secondary ml-1" aria-hidden />
              {usernames.map(u => (
                <span key={u.value} className="inline-flex items-center gap-1 bg-success-tint text-success text-sm font-medium pl-2.5 pr-1 py-0.5 rounded-pill">
                  {u.label}
                  <button type="button" onClick={() => f.removeUsername(u.value)} aria-label={`Hapus ${u.label}`} className="w-6 h-6 rounded-full flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
                    <X size={12} aria-hidden />
                  </button>
                </span>
              ))}
              <input
                id="blast-target"
                value={f.usernameInput}
                onChange={e => f.setUsernameInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); f.addByRawInput(f.usernameInput) } }}
                disabled={full || f.resolving}
                placeholder={isEmail ? 'Alamat email' : channel === 'telegram' ? 'Username Telegram' : 'Username'}
                aria-describedby="blast-target-help"
                autoComplete="off"
                className="flex-1 min-w-[160px] border-none outline-none text-base max-lg:text-md text-primary bg-transparent py-1 placeholder:text-tertiary"
              />
            </div>
            {f.suggestions.length > 0 && (
              <ul role="listbox" aria-label="Saran username" className="absolute z-10 mt-1 w-full bg-surface border border-border rounded-sm shadow-md overflow-hidden list-none m-0 p-0">
                {f.suggestions.map(s => (
                  <li key={s.value}>
                    <button type="button" onClick={() => f.addFromSuggestion(s)} className="w-full text-left px-3 min-h-10 max-lg:min-h-11 text-base text-primary hover:bg-success-tint focus-visible:bg-success-tint focus-visible:outline-none">
                      {s.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </>}
    </Step>
  )
}
