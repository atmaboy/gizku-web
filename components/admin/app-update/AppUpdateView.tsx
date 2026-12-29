'use client'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Check, ChevronDown, History, Hourglass, Minus, Plus, RotateCw, RotateCcw, TriangleAlert } from 'lucide-react'
import ConfirmPasswordModal, { type ConfirmRequest } from '@/components/admin/ConfirmPasswordModal'
import { Button, Card, Input, SegmentedControl, Select, Skeleton } from '@/components/admin/ui'
import {
  CHANGE_LABEL, COPY_MAX, PLATFORM_NAME, REPEAT_DAYS, UPDATE_PLATFORMS, VERSION_TOKEN,
  changeText, describeChanges, describeMode, validateAppUpdate,
  type AppUpdateConfig, type PlatformUpdate, type UpdateChange, type UpdateCopy, type UpdateLang, type UpdateMode, type UpdatePlatform,
} from '@/lib/appUpdate'
import { compareSemver } from '@/lib/version'
import { cn } from '@/lib/utils'
import AppPreview from './AppPreview'
import UserPicker from './UserPicker'
import { PlatformIcon } from './icons'

type LogRow = { id: string; platform: UpdatePlatform; changes: UpdateChange[]; createdAt: string }
type Overview = {
  config: AppUpdateConfig
  versions: Record<UpdatePlatform, string[]>
  usernames: Record<string, string>
  log: LogRow[]
}

const olderThan = (versions: string[], latest: string | null) =>
  latest ? versions.filter(v => compareSemver(v, latest) < 0) : []

/** Isi pilihan yang masih kosong supaya dropdown selalu punya nilai. Dipakai untuk draf maupun pembanding. */
function withDefaults(c: PlatformUpdate, versions: string[]): PlatformUpdate {
  const latest = c.latest ?? versions.at(-1) ?? null
  return { ...c, latest, upTo: c.upTo ?? olderThan(versions, latest).at(-1) ?? null }
}

function appleId(url: string) {
  return url.match(/\/id(\d+)/)?.[1] ?? ''
}

const fmtWhen = (iso: string) => new Date(iso).toLocaleString('id-ID', {
  timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
})

function Row({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  const cls = 'w-[104px] flex-none pt-2 max-lg:w-full max-lg:pt-0 text-base font-semibold text-primary'
  return (
    <div className="flex gap-4 max-lg:flex-col max-lg:gap-1.5">
      {htmlFor ? <label htmlFor={htmlFor} className={cls}>{label}</label> : <div className={cls}>{label}</div>}
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  )
}

function Step({ n, title, last, children }: { n: number; title: string; last?: boolean; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`st-${n}`} className={cn('relative', !last && 'pb-7')}>
      {!last && <span aria-hidden className="absolute left-[13px] top-9 bottom-1 w-0.5 bg-border max-lg:hidden" />}
      <div className="flex items-center gap-3.5">
        <span aria-hidden className="size-7 shrink-0 rounded-full bg-brand text-white text-sm font-semibold flex items-center justify-center">{n}</span>
        <h2 id={`st-${n}`} className="text-md font-semibold text-primary">{title}</h2>
      </div>
      <div className="pt-5 pl-[42px] max-lg:pl-0 flex flex-col gap-5">{children}</div>
    </section>
  )
}

export default function AppUpdateView() {
  const [data, setData] = useState<Overview | null>(null)
  const [failed, setFailed] = useState(false)
  const [saved, setSaved] = useState<AppUpdateConfig | null>(null)
  const [draft, setDraft] = useState<AppUpdateConfig | null>(null)
  const [os, setOs] = useState<UpdatePlatform>('android')
  const [lang, setLang] = useState<UpdateLang>('id')
  const [full, setFull] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const [iosId, setIosId] = useState('')
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [saving, setSaving] = useState(false)

  /** `only` = platform yang baru disimpan; draf platform lain (belum disimpan) dibiarkan. */
  const apply = useCallback((d: Overview, only?: UpdatePlatform) => {
    const next = {
      android: withDefaults(d.config.android, d.versions.android),
      ios: withDefaults(d.config.ios, d.versions.ios),
    }
    setData(prev => ({ ...d, usernames: { ...prev?.usernames, ...d.usernames } }))
    setSaved(next)
    setDraft(prev => (only && prev ? { ...prev, [only]: structuredClone(next[only]) } : structuredClone(next)))
    setIosId(appleId(d.config.ios.storeUrl))
  }, [])

  const load = useCallback(() => {
    setFailed(false)
    fetch('/api/admin/app-update')
      .then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then(d => apply(d))
      .catch(() => setFailed(true))
  }, [apply])
  useEffect(load, [load])

  if (failed) {
    return (
      <Card className="w-full max-w-[800px]">
        <div role="alert" className="flex flex-col items-center gap-4 py-10">
          <span className="size-14 rounded-full bg-danger-tint text-danger-text flex items-center justify-center"><TriangleAlert size={26} aria-hidden /></span>
          <p className="text-md font-semibold text-primary">Gagal memuat</p>
          <Button icon={RotateCw} onClick={load}>Coba lagi</Button>
        </div>
      </Card>
    )
  }
  if (!data || !saved || !draft) {
    return (
      <div role="status" aria-label="Memuat" className="w-full max-w-[800px] flex flex-col gap-4">
        <div className="flex gap-3"><Skeleton className="h-16 flex-1 rounded-md" /><Skeleton className="h-16 flex-1 rounded-md" /></div>
        <Skeleton className="h-[420px] rounded-md" />
      </div>
    )
  }

  const d = draft[os]
  const versions = data.versions[os]
  const older = olderThan(versions, d.latest)
  const active = d.mode !== 'off'
  const changes = describeChanges(saved[os], d)
  const error = validateAppUpdate(os, d, versions)
  const unreleased = versions.length === 0

  const set = (patch: Partial<PlatformUpdate> | ((c: PlatformUpdate) => Partial<PlatformUpdate>)) =>
    setDraft(prev => ({ ...prev!, [os]: { ...prev![os], ...(typeof patch === 'function' ? patch(prev![os]) : patch) } }))

  /** Ganti versi Terbaru: rollout dicentang ulang, dan batas versi diturunkan kalau melewatinya. */
  function setLatest(latest: string) {
    const below = olderThan(versions, latest)
    set(c => ({
      latest,
      rollout: latest === saved![os].latest && saved![os].rollout,
      upTo: c.upTo && below.includes(c.upTo) ? c.upTo : below.at(-1) ?? null,
      mode: below.length ? c.mode : 'off',
    }))
  }

  const copy: UpdateCopy | null = d.mode === 'off' ? null : d.copy[d.mode][lang]
  function setCopy(patch: Partial<UpdateCopy>) {
    set(c => {
      if (c.mode === 'off') return {}
      return { copy: { ...c.copy, [c.mode]: { ...c.copy[c.mode], [lang]: { ...c.copy[c.mode][lang], ...patch } } } }
    })
  }

  function askSave(platform: UpdatePlatform, config: PlatformUpdate, extra: Pick<ConfirmRequest, 'changes' | 'warning'>) {
    setConfirm({
      title: `Simpan ${PLATFORM_NAME[platform]}?`,
      confirmLabel: 'Simpan',
      severity: extra.warning ? 'red' : 'green',
      ...extra,
      onConfirm: async (adminPassword: string) => {
        setSaving(true)
        try {
          const r = await fetch('/api/admin/app-update?action=save', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ platform, config, adminPassword }),
          })
          const body = await r.json().catch(() => ({}))
          if (r.ok) { apply(body, platform); setConfirm(null); toast.success('Tersimpan') }
          else { toast.error(body.error ?? 'Gagal menyimpan'); if (r.status !== 401) setConfirm(null) }
        } catch {
          toast.error('Gagal menghubungi server')
        } finally {
          setSaving(false)
        }
      },
    })
  }

  function save() {
    const touchesLock = d.mode === 'force' && changes.some(c => c.field === 'update' || c.field === 'users')
    askSave(os, d, {
      changes: changes.map(c => ({ label: CHANGE_LABEL[c.field], value: changeText(c), danger: d.mode === 'force' && (c.field === 'update' || c.field === 'users') })),
      warning: touchesLock
        ? `${d.audience === 'some' ? `${d.userIds.length} user` : 'Semua user'} di ≤${d.upTo} terkunci sampai update.`
        : undefined,
    })
  }

  return (
    <div className="w-full max-w-[800px] flex flex-col gap-4">
      <div role="tablist" aria-label="Platform" className="flex gap-3 max-lg:flex-col max-lg:gap-2">
        {UPDATE_PLATFORMS.map(p => {
          const c = draft[p]
          const notLive = data.versions[p].length === 0
          const on = os === p
          const status = notLive ? 'Belum rilis' : c.mode === 'off' ? 'Mati' : c.mode === 'force' ? 'Force' : 'Soft'
          const detail = !notLive && c.mode !== 'off' ? `≤${c.upTo}${c.audience === 'some' ? ` · ${c.userIds.length}` : ''}` : ''
          const dirty = !notLive && describeChanges(saved[p], c).length > 0
          return (
            <button key={p} type="button" role="tab" aria-selected={on} onClick={() => { setOs(p); setFull(false) }}
              aria-label={`${PLATFORM_NAME[p]}, ${notLive ? 'belum rilis' : describeMode(c)}${dirty ? ', belum disimpan' : ''}`}
              className={cn('flex-1 min-h-16 px-4 py-3 rounded-md border-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-left text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                on ? 'border-brand bg-green-100' : 'border-border bg-surface')}>
              <span className="flex-1 inline-flex items-center gap-2 text-md font-semibold">
                <PlatformIcon platform={p} size={22} />{PLATFORM_NAME[p]}
                {dirty && <span className="size-2 rounded-full bg-warning" />}
              </span>
              <span className={cn('inline-flex gap-1.5 whitespace-nowrap text-base', status === 'Force' ? 'text-danger-text' : status === 'Soft' ? 'text-ink-900' : 'text-secondary')}>
                <span>{status}</span><span className="font-semibold tabular-nums">{detail}</span>
              </span>
            </button>
          )
        })}
      </div>

      {unreleased ? (
        <Card>
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <PlatformIcon platform={os} size={40} className="text-secondary" />
            <p className="text-md font-semibold text-primary">Belum rilis</p>
            {os === 'ios' && (
              <form className="flex gap-2 w-full max-w-[340px]" onSubmit={e => {
                e.preventDefault()
                if (!/^\d{6,}$/.test(iosId)) return
                askSave('ios', { ...saved.ios, latest: null, upTo: null, mode: 'off', storeUrl: `https://apps.apple.com/app/id${iosId}` }, {
                  changes: [{ label: CHANGE_LABEL.storeUrl, value: `apps.apple.com/app/id${iosId}` }],
                })
              }}>
                <Input inputMode="numeric" aria-label="Apple ID aplikasi" placeholder="Apple ID aplikasi" value={iosId} onChange={e => setIosId(e.target.value.trim())} className="flex-1 min-w-0" />
                <Button type="submit" disabled={!/^\d{6,}$/.test(iosId)}>Simpan</Button>
              </form>
            )}
          </div>
        </Card>
      ) : (
        <>
          <Card bodyClassName="p-6 max-lg:px-4 max-lg:py-5">
            <Step n={1} title="Versi di store">
              <Row label="Terbaru" htmlFor="u-latest">
                <Select id="u-latest" className="w-[140px]" value={d.latest ?? ''} onChange={e => setLatest(e.target.value)}>
                  {versions.map(v => <option key={v} value={v}>{v}</option>)}
                </Select>
              </Row>
              <Row label="Rollout">
                <button type="button" role="checkbox" aria-checked={d.rollout} aria-label="Rollout sudah 100%" title="Semua user sudah bisa mengunduh versi ini"
                  onClick={() => set(c => ({ rollout: !c.rollout }))}
                  className={cn('inline-flex items-center gap-2 min-h-[38px] max-lg:min-h-11 px-3 rounded-sm border text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                    d.rollout ? 'bg-green-100 border-grey-200 text-success' : 'bg-warning-tint border-warning-border text-ink-900')}>
                  {d.rollout ? <Check size={16} aria-hidden /> : <Hourglass size={16} aria-hidden />}Sudah 100%
                </button>
              </Row>
              <Row label="Tautan" htmlFor="u-url">
                <Input id="u-url" type="url" value={d.storeUrl} onChange={e => set({ storeUrl: e.target.value })} />
              </Row>
            </Step>

            <Step n={2} title="Jenis update" last={!active}>
              <div role="radiogroup" aria-labelledby="st-2" className="flex flex-col gap-2">
                {([['off', 'Mati', ''], ['force', 'Force update', 'Wajib, app terkunci'], ['soft', 'Soft update', 'Bisa ditunda']] as [UpdateMode, string, string][]).map(([value, label, hint]) => {
                  const disabled = value !== 'off' && older.length === 0
                  return (
                    <label key={value} className={cn('flex flex-wrap items-center gap-x-3 gap-y-0.5 min-h-12 px-3.5 py-2.5 rounded-sm border',
                      d.mode === value ? 'border-brand bg-green-100' : 'border-border-strong bg-surface', disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer')}>
                      <input type="radio" name="u-mode" checked={d.mode === value} disabled={disabled} onChange={() => set({ mode: value })} className="size-[18px] accent-brand" />
                      <span className="w-[104px] text-base font-semibold text-primary">{label}</span>
                      {hint && <span className="text-base text-secondary">{hint}</span>}
                    </label>
                  )
                })}
              </div>
            </Step>

            {active && copy && (
              <>
                <Step n={3} title="Yang kena">
                  <Row label="Versi" htmlFor="u-upto">
                    <Select id="u-upto" className="w-[140px]" value={d.upTo ?? ''} onChange={e => set({ upTo: e.target.value })}>
                      {older.map(v => <option key={v} value={v}>{v}</option>)}
                    </Select>
                    <p className="mt-1.5 text-base text-secondary">
                      {d.upTo} ke bawah {d.mode === 'force' ? 'tidak bisa pakai app' : 'diajak update, bisa ditunda'}{d.audience === 'some' ? ' (user tertentu)' : ''}
                    </p>
                  </Row>
                  <Row label="User">
                    <UserPicker key={os} audience={d.audience} userIds={d.userIds} usernames={data.usernames}
                      onAudience={audience => set({ audience })}
                      onChange={update => set(c => ({ userIds: update(c.userIds) }))}
                      onFound={found => setData(prev => prev && { ...prev, usernames: { ...prev.usernames, ...Object.fromEntries(found.map(u => [u.id, u.username])) } })} />
                  </Row>
                  {d.mode === 'soft' && (
                    <Row label="Muncul lagi">
                      <div role="group" aria-label="Muncul lagi setelah" className="inline-flex items-center rounded-sm border border-border-strong">
                        <button type="button" aria-label="Kurangi hari" disabled={d.repeatDays <= REPEAT_DAYS.min} onClick={() => set(c => ({ repeatDays: c.repeatDays - 1 }))}
                          className="w-10 min-h-[38px] max-lg:min-h-11 flex items-center justify-center text-ink-900 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><Minus size={16} aria-hidden /></button>
                        <span aria-live="polite" title="Muncul lagi setelah ditunda" className="min-w-[72px] text-center text-sm font-semibold tabular-nums">{d.repeatDays} hari</span>
                        <button type="button" aria-label="Tambah hari" disabled={d.repeatDays >= REPEAT_DAYS.max} onClick={() => set(c => ({ repeatDays: c.repeatDays + 1 }))}
                          className="w-10 min-h-[38px] max-lg:min-h-11 flex items-center justify-center text-ink-900 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><Plus size={16} aria-hidden /></button>
                      </div>
                    </Row>
                  )}
                </Step>

                <Step n={4} title="Tampilan di app" last>
                  <Row label="Bahasa">
                    <SegmentedControl size="sm" mobileGrid={false} ariaLabel="Bahasa teks update" value={lang} onChange={setLang}
                      options={[{ value: 'id', label: 'ID' }, { value: 'en', label: 'EN' }]} />
                  </Row>
                  <Row label="Judul" htmlFor="u-title">
                    <Input id="u-title" maxLength={COPY_MAX.title} value={copy.title} invalid={!copy.title.trim()} onChange={e => setCopy({ title: e.target.value })} />
                    {copy.title.includes(VERSION_TOKEN) && <p className="mt-1.5 text-sm text-secondary">{VERSION_TOKEN} diganti nomor versi Terbaru.</p>}
                  </Row>
                  <Row label="Deskripsi" htmlFor="u-body">
                    <Input id="u-body" maxLength={COPY_MAX.body} value={copy.body} invalid={!copy.body.trim()} onChange={e => setCopy({ body: e.target.value })} />
                  </Row>
                  <Row label="Pratinjau">
                    <AppPreview kind={d.mode === 'force' ? 'force' : 'soft'} lang={lang} copy={copy} current={d.upTo ?? ''} latest={d.latest ?? ''} full={full} />
                    <button type="button" aria-pressed={full} onClick={() => setFull(f => !f)}
                      className="mt-1 min-h-8 max-lg:min-h-11 text-sm font-semibold text-link rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
                      {full ? 'Ringkas' : 'Lihat satu layar'}
                    </button>
                  </Row>
                </Step>
              </>
            )}
          </Card>

          <Card noPadding>
            <button type="button" aria-expanded={logOpen} onClick={() => setLogOpen(o => !o)}
              className="w-full min-h-[52px] px-4 flex items-center gap-2.5 text-md font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600">
              <History size={18} className="text-secondary" aria-hidden />Riwayat
              <ChevronDown size={18} aria-hidden className={cn('ml-auto text-secondary transition-transform', logOpen && 'rotate-180')} />
            </button>
            {logOpen && (data.log.length === 0
              ? <p className="px-4 py-3 border-t border-border text-base text-secondary">Belum ada perubahan.</p>
              : data.log.flatMap(r => r.changes.map((c, i) => (
                <div key={`${r.id}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-12 px-4 py-2.5 border-t border-border text-base text-primary">
                  <span role="img" aria-label={PLATFORM_NAME[r.platform]} className="text-secondary flex"><PlatformIcon platform={r.platform} size={18} /></span>
                  <span className="font-semibold">{CHANGE_LABEL[c.field]}</span>
                  <span className="flex-1 min-w-0 tabular-nums break-words">{changeText(c)}</span>
                  <span className="text-sm text-secondary">{fmtWhen(r.createdAt)}</span>
                </div>
              ))))}
          </Card>

          {changes.length > 0 && (
            <div role="status" className="sticky bottom-4 z-10 flex items-center gap-2 rounded-md bg-toast text-white shadow-md pl-4 pr-2.5 py-2.5">
              <span className="flex-1 text-base font-medium">{error ?? `${changes.length} perubahan`}</span>
              <button type="button" aria-label="Batalkan perubahan" title="Batalkan" onClick={() => set(structuredClone(saved[os]))}
                className="size-11 flex items-center justify-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><RotateCcw size={18} aria-hidden /></button>
              <Button variant="outline" disabled={!!error} onClick={save}>Simpan</Button>
            </div>
          )}
        </>
      )}

      <ConfirmPasswordModal request={confirm} loading={saving} onCancel={() => setConfirm(null)} />
    </div>
  )
}
