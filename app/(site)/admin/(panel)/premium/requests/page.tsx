'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Inbox, Lock, RefreshCw, Search, Settings2, ShieldCheck, Star } from 'lucide-react'
import AdminPage from '@/components/admin/shell/AdminPage'
import ConfirmPasswordModal, { type ConfirmRequest } from '@/components/admin/ConfirmPasswordModal'
import { Badge, Button, Card, EmptyState, FormField, Input, Select, Skeleton, Switch, Tabs } from '@/components/admin/ui'
import type { SalePlan } from '@/lib/premiumSale'
import { cn } from '@/lib/utils'

type Status = 'requested' | 'paid' | 'declined' | 'all'
type Row = {
  id: string; orderNo: string; userId: string; username: string; email: string | null; planKey: string; status: string
  durationDays: number | null; source: string | null; createdAt: string; decidedAt: string | null; decidedBy: string | null
  periodStart: string | null; periodEnd: string | null
  activity: { meals: number; days: number }; feedback: { rating: number | null; count: number } | null
  retryAfter: string | null; daysLeft: number | null
}
type Data = {
  rows: Row[]; counts: Record<Status, number>
  summary: { requested: number; active: number; feedback30: number; avgRating30: number | null }
  plans: SalePlan[]
}
type ListState = 'loading' | 'error' | 'ready'

const SOURCE: Record<string, string> = {
  weekly: 'tab Mingguan', monthly: 'tab Bulanan', goal_macro: 'target makro', daily_past: 'harian terkunci',
  settings_card: 'kartu Pengaturan', profile_card: 'kartu Profil', sheet: 'sheet Premium', status: 'Status Premium',
}
const DURATIONS = [7, 14, 30, 60]
const cap = (k: string) => k.charAt(0).toUpperCase() + k.slice(1)
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }) : '-')
const fmtTime = (iso: string) => new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })

function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex gap-px" aria-label={`${n} dari 5 bintang`}>
      {[1, 2, 3, 4, 5].map(i => <Star key={i} size={12} aria-hidden className={i <= n ? 'fill-carbs text-carbs' : 'fill-grey-300 text-grey-300'} />)}
    </span>
  )
}

function DurationPicker({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const custom = !DURATIONS.includes(value)
  return (
    <span className="inline-flex items-center gap-1.5">
      <Select aria-label={label} className="w-[118px]" value={custom ? 'other' : String(value)}
        onChange={e => onChange(e.target.value === 'other' ? (custom ? value : 21) : Number(e.target.value))}>
        {DURATIONS.map(d => <option key={d} value={d}>{d} hari</option>)}
        <option value="other">Lainnya…</option>
      </Select>
      {custom && <Input type="number" min={1} max={365} aria-label={`${label} (hari, 1–365)`} className="w-[76px]" value={value}
        onChange={e => onChange(Math.round(Number(e.target.value) || 0))} />}
    </span>
  )
}

export default function PlanRequestsPage() {
  const [status, setStatus] = useState<Status>('requested')
  const [q, setQ] = useState('')
  const [query, setQuery] = useState('')
  const [data, setData] = useState<Data | null>(null)
  const [state, setState] = useState<ListState>('loading')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [days, setDays] = useState<Record<string, number>>({})
  const [bulkDays, setBulkDays] = useState(14)
  const [busy, setBusy] = useState<string | null>(null)
  const [settings, setSettings] = useState<SalePlan | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [confirming, setConfirming] = useState(false)

  const load = useCallback(async (s: Status, search: string) => {
    setState('loading')
    try {
      const r = await fetch(`/api/admin/premium/requests?status=${s}&q=${encodeURIComponent(search)}`)
      if (!r.ok) throw new Error()
      const d: Data = await r.json()
      setData(d); setState('ready'); setSelected(new Set())
      setSettings(prev => prev ?? structuredClone(d.plans[0] ?? null))
      setBulkDays(d.plans[0]?.duration.value ?? 14)
    } catch { setState('error') }
  }, [])
  useEffect(() => { load(status, query) }, [load, status, query])

  const rows = useMemo(() => data?.rows ?? [], [data])
  const pendingIds = rows.filter(r => r.status === 'requested').map(r => r.id)
  const daysFor = (r: Row) => days[r.id] ?? r.durationDays ?? 14

  async function post(action: string, body: object) {
    const r = await fetch(`/api/admin/premium/requests?action=${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error ?? 'Terjadi kesalahan')
    return d
  }

  async function approve(list: Row[], override?: number) {
    setBusy('approve')
    try {
      let okCount = 0
      for (const r of list) {
        const d = await post('approve', { ids: [r.id], days: override ?? daysFor(r) })
        const res = d.results?.[0]
        if (res?.ok) {
          okCount++
          if (list.length === 1) toast.success(`Paket ${cap(r.planKey)} ${res.days} hari aktif untuk @${r.username}. Push, Notifikasi, dan email terkirim.`)
        } else toast.error(`@${r.username}: ${res?.error ?? 'gagal'}`)
      }
      if (list.length > 1 && okCount) toast.success(`${okCount} paket disetujui. Push, Notifikasi, dan email terkirim.`)
      await load(status, query)
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(null) }
  }
  async function decline(ids: string[]) {
    setBusy('decline')
    try { const d = await post('decline', { ids }); toast.success(`${d.declined.length} permintaan ditolak`); await load(status, query) }
    catch (e) { toast.error((e as Error).message) } finally { setBusy(null) }
  }
  async function end(r: Row) {
    if (!window.confirm(`Akhiri paket ${cap(r.planKey)} untuk @${r.username} sekarang?`)) return
    setBusy(r.id)
    try { await post('end', { id: r.id }); toast.success('Paket diakhiri'); await load(status, query) }
    catch (e) { toast.error((e as Error).message) } finally { setBusy(null) }
  }

  function saveSettings() {
    if (!settings) return
    setConfirm({
      title: 'Simpan setelan paket persetujuan?', message: 'Berlaku untuk permintaan dan feedback berikutnya.', confirmLabel: 'Simpan', severity: 'green',
      onConfirm: async (pwd: string) => {
        setConfirming(true)
        try {
          const cur = await fetch('/api/admin/premium').then(r => r.json())
          const plans = (cur.sale.plans as SalePlan[]).map(p => (p.key === settings.key ? { ...p, approval: settings.approval } : p))
          const r = await fetch('/api/admin/premium?action=update_config', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ patch: { plans }, adminPassword: pwd }),
          })
          const d = await r.json().catch(() => ({}))
          if (r.ok) { toast.success('Berhasil'); setConfirm(null) } else { toast.error(d.error ?? 'Gagal menyimpan'); if (r.status !== 401) setConfirm(null) }
        } finally { setConfirming(false) }
      },
    })
  }

  const counts = data?.counts ?? { requested: 0, paid: 0, declined: 0, all: 0 }
  const tabs = [
    { value: 'requested' as const, label: <>Menunggu <span className="tabular-nums">({counts.requested})</span></> },
    { value: 'paid' as const, label: <>Disetujui <span className="tabular-nums">({counts.paid})</span></> },
    { value: 'declined' as const, label: <>Ditolak <span className="tabular-nums">({counts.declined})</span></> },
    { value: 'all' as const, label: <>Semua <span className="tabular-nums">({counts.all})</span></> },
  ]
  const emptyText: Record<Status, string> = {
    requested: 'Belum ada permintaan yang menunggu.', paid: 'Belum ada paket yang disetujui.', declined: 'Belum ada permintaan yang ditolak.', all: 'Belum ada permintaan paket.',
  }
  const statusChip = (r: Row) => {
    if (r.status === 'requested') return <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-grey-100 text-ink-900">Menunggu</span>
    if (r.status === 'paid') {
      const live = r.periodEnd && new Date(r.periodEnd).getTime() > Date.now()
      return <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full', live ? 'bg-success-tint text-success' : 'bg-grey-100 text-ink-900')}>{live ? 'Aktif' : 'Berakhir'}</span>
    }
    if (r.status === 'declined') return <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-grey-100 text-ink-900">Ditolak</span>
    return <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-muted text-secondary">Dibatalkan</span>
  }
  const allChecked = pendingIds.length > 0 && pendingIds.every(id => selected.has(id))
  const a = settings?.approval

  return (
    <AdminPage
      title="Permintaan Paket"
      breadcrumb={[{ label: 'Paket Premium', href: '/admin/premium' }, { label: 'Permintaan Paket' }]}
      actions={<Badge variant={counts.requested ? 'danger' : 'light'} pill>{counts.requested} menunggu</Badge>}
    >
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 max-lg:gap-4 items-start">
        <div className="xl:col-span-8 min-w-0">
          <Card outline="brand" icon={Inbox} title="Permintaan" subtitle="User yang meminta paket persetujuan dari app.">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3 justify-between">
                <Tabs items={tabs} value={status} onChange={v => setStatus(v)} variant="pills" ariaLabel="Status permintaan" />
                <form className="flex items-center gap-2 max-lg:w-full" onSubmit={e => { e.preventDefault(); setQuery(q.trim()) }} role="search">
                  <Input aria-label="Cari username atau email" placeholder="Cari username atau email" value={q} onChange={e => setQ(e.target.value)} className="w-[220px] max-lg:flex-1" />
                  <Button type="submit" variant="outline" icon={Search} aria-label="Cari">Cari</Button>
                </form>
              </div>

              {state === 'error' && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 rounded-md bg-[#fff0e2] text-[#9a4400] text-sm">
                  <span>Daftar permintaan belum bisa dimuat. Periksa koneksi, lalu muat ulang.</span>
                  <Button size="sm" variant="outline-danger" icon={RefreshCw} onClick={() => load(status, query)}>Muat ulang</Button>
                </div>
              )}

              {selected.size > 0 && state === 'ready' && (
                <div className="flex flex-wrap items-center gap-2.5 px-3 py-2.5 rounded-md bg-green-100 border border-grey-200 text-sm">
                  <strong className="font-semibold">{selected.size} dipilih</strong>
                  <span className="text-secondary">· Durasi</span>
                  <DurationPicker value={bulkDays} onChange={setBulkDays} label="Durasi untuk semua yang dipilih" />
                  <Button size="sm" loading={busy === 'approve'} onClick={() => approve(rows.filter(r => selected.has(r.id)), bulkDays)}>Setujui semua</Button>
                  <Button size="sm" variant="outline-danger" loading={busy === 'decline'} onClick={() => decline([...selected])}>Tolak</Button>
                  <Button size="sm" variant="link" onClick={() => setSelected(new Set())}>Batal pilih</Button>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="tabel-aksi tabel-tumpuk w-full min-w-[820px] border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-secondary text-xs uppercase tracking-wide">
                      <th className="p-2 w-8">
                        <input type="checkbox" aria-label="Pilih semua yang menunggu" className="size-4 accent-green-700" disabled={!pendingIds.length || state !== 'ready'} checked={allChecked}
                          onChange={e => setSelected(e.target.checked ? new Set(pendingIds) : new Set())} />
                      </th>
                      <th className="p-2 font-semibold">User</th><th className="p-2 font-semibold">Diminta</th><th className="p-2 font-semibold">Aktivitas 30 hari</th>
                      <th className="p-2 font-semibold">Paket</th><th className="p-2 font-semibold">Status</th><th className="p-2 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody aria-busy={state === 'loading'}>
                    {state === 'loading' && [0, 1, 2, 3].map(i => (
                      <tr key={i} className="border-t border-border h-[64px]"><td colSpan={7} className="p-2.5"><Skeleton className="h-9 w-full rounded-md" /></td></tr>
                    ))}
                    {state === 'ready' && rows.map(r => (
                      <tr key={r.id} className="border-t border-border align-top">
                        <td className="p-2.5">
                          {r.status === 'requested' && <input type="checkbox" aria-label={`Pilih @${r.username}`} className="size-4 accent-green-700" checked={selected.has(r.id)}
                            onChange={e => setSelected(prev => { const n = new Set(prev); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n })} />}
                        </td>
                        <td className="p-2.5">
                          <Link href={`/admin/users/${r.userId}`} className="font-semibold text-primary hover:underline">@{r.username}</Link>
                          <div className="text-xs text-secondary truncate max-w-[200px]">{r.email ?? '-'}</div>
                        </td>
                        <td data-label="Diminta" className="p-2.5 whitespace-nowrap">
                          <div>{fmtTime(r.createdAt)}</div>
                          {r.source && <div className="text-xs text-secondary">dari {SOURCE[r.source] ?? r.source}</div>}
                        </td>
                        <td data-label="Aktivitas 30 hari" className="p-2.5 whitespace-nowrap"><div className="tabular-nums">{r.activity.meals} analisa</div><div className="text-xs text-secondary tabular-nums">{r.activity.days} hari aktif</div></td>
                        <td data-label="Paket" className="p-2.5">
                          {r.status === 'requested' ? (
                            <div className="flex flex-col gap-1.5">
                              <span className="inline-flex items-center gap-1 text-xs font-semibold"><ShieldCheck size={14} className="text-success" aria-hidden />{cap(r.planKey)}</span>
                              <DurationPicker value={daysFor(r)} onChange={n => setDays(d => ({ ...d, [r.id]: n }))} label={`Durasi paket @${r.username}`} />
                            </div>
                          ) : r.status === 'paid' ? (
                            <div>
                              <div><strong>{cap(r.planKey)}</strong> · {fmt(r.periodStart)} – {fmt(r.periodEnd)}{r.daysLeft ? ` · sisa ${r.daysLeft} hari` : ''}</div>
                              <div className="text-xs text-secondary mt-0.5 inline-flex items-center gap-1">
                                {r.feedback?.rating ? <><Stars n={r.feedback.rating} /> {r.feedback.rating} dari 5 · feedback masuk</> : 'Belum ada feedback'}
                              </div>
                            </div>
                          ) : r.status === 'declined' ? (
                            <div><strong>{cap(r.planKey)}</strong><div className="text-xs text-secondary">{r.retryAfter ? `Bisa minta lagi ${fmt(r.retryAfter)}` : ''}</div></div>
                          ) : <strong>{cap(r.planKey)}</strong>}
                        </td>
                        <td data-label="Status" className="p-2.5">{statusChip(r)}</td>
                        <td className="p-2.5">
                          <div className="flex justify-end gap-1.5">
                            {r.status === 'requested' && <>
                              <Button size="sm" loading={busy === 'approve'} onClick={() => approve([r])}>Setujui</Button>
                              <Button size="sm" variant="outline-danger" onClick={() => decline([r.id])}>Tolak</Button>
                            </>}
                            {r.status === 'paid' && r.periodEnd && new Date(r.periodEnd).getTime() > Date.now() &&
                              <Button size="sm" variant="outline" loading={busy === r.id} onClick={() => end(r)}>Akhiri</Button>}
                            {r.status === 'declined' && <Button size="sm" variant="outline-primary" loading={busy === 'approve'} onClick={() => approve([r])}>Setujui</Button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {state === 'ready' && rows.length === 0 && <EmptyState icon={Inbox} title={emptyText[status]} description={query ? `Tidak ada hasil untuk "${query}".` : undefined} />}
              </div>
            </div>
          </Card>
        </div>

        <div className="xl:col-span-4 flex flex-col gap-5 max-lg:gap-4 min-w-0">
          <Card icon={Star} title="Ringkasan">
            {data ? (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    ['Menunggu', data.summary.requested], ['Paket aktif', data.summary.active],
                    ['Feedback masuk', data.summary.feedback30], ['Rata-rata rating', data.summary.avgRating30 === null ? '-' : data.summary.avgRating30.toFixed(1)],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-md border border-border px-3 py-2.5">
                      <div className="text-xs text-secondary">{k}</div><div className="text-lg font-bold tabular-nums">{v}</div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-secondary">Feedback dan rating: 30 hari terakhir.</p>
                <Link href="/admin/reports?label=plan_feedback" className="text-sm font-semibold text-link hover:underline">Lihat Feedback Paket di Laporan &amp; Helpdesk →</Link>
              </div>
            ) : <Skeleton className="h-[160px] rounded-md" />}
          </Card>

          <Card icon={Settings2} title="Setelan paket persetujuan" subtitle="Durasi dan aktif/nonaktif diatur di Daftar Paket."
            footer={<div className="flex justify-end"><Button icon={Lock} onClick={saveSettings} disabled={!settings}>Simpan</Button></div>}>
            {settings && a ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2 flex-wrap">
                  {data && data.plans.length > 1 ? (
                    <Select aria-label="Paket" value={settings.key} onChange={e => setSettings(structuredClone(data.plans.find(p => p.key === e.target.value) ?? null))}>
                      {data.plans.map(p => <option key={p.key} value={p.key}>{cap(p.key)} · {p.duration.value} hari · Gratis</option>)}
                    </Select>
                  ) : <strong className="text-base">{cap(settings.key)} · {settings.duration.value} hari · Gratis</strong>}
                  <span title={settings.active ? 'Paket tampil di app' : 'Paket tidak tampil di app; permintaan yang sudah masuk tetap bisa diproses'}
                    className={cn('text-xs font-semibold px-2 py-0.5 rounded-full', settings.active ? 'bg-success-tint text-success' : 'bg-grey-100 text-ink-900')}>
                    {settings.active ? 'Aktif' : 'Nonaktif'}
                  </span>
                  <Link href="/admin/premium" className="text-sm font-semibold text-link hover:underline">Ubah di Daftar Paket</Link>
                </div>
                <fieldset className="border-0 m-0 p-0 flex flex-col gap-2.5">
                  <legend className="text-base font-semibold mb-1">Minta feedback</legend>
                  <div className="flex items-center gap-3"><Switch checked={a.feedback.enabled} ariaLabel="Minta feedback"
                    onChange={v => setSettings(s => s && { ...s, approval: { ...s.approval!, feedback: { ...s.approval!.feedback, enabled: v } } })} /><span className="text-sm">Aktif</span></div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <FormField label="Hari ke-" htmlFor="fb-day"><Input id="fb-day" type="number" min={1} value={a.feedback.day}
                      onChange={e => setSettings(s => s && { ...s, approval: { ...s.approval!, feedback: { ...s.approval!.feedback, day: Math.round(Number(e.target.value) || 0) } } })} /></FormField>
                    <FormField label="Hari sebelum berakhir" htmlFor="fb-end"><Input id="fb-end" type="number" min={1} value={a.feedback.beforeEnd}
                      onChange={e => setSettings(s => s && { ...s, approval: { ...s.approval!, feedback: { ...s.approval!.feedback, beforeEnd: Math.round(Number(e.target.value) || 0) } } })} /></FormField>
                  </div>
                  {a.feedback.day + a.feedback.beforeEnd >= settings.duration.value && <p className="text-xs text-[#1b1f1b]">Hanya feedback akhir yang akan muncul (durasi paket terlalu pendek).</p>}
                </fieldset>
                <FormField label="Jeda minta lagi setelah ditolak (hari)" htmlFor="cooldown"><Input id="cooldown" type="number" min={0} value={a.cooldownDays}
                  onChange={e => setSettings(s => s && { ...s, approval: { ...s.approval!, cooldownDays: Math.round(Number(e.target.value) || 0) } })} /></FormField>
                <div className="flex items-center gap-3"><Switch checked={a.oncePerUser} ariaLabel="Sekali per akun"
                  onChange={v => setSettings(s => s && { ...s, approval: { ...s.approval!, oncePerUser: v } })} /><span className="text-sm">Sekali per akun</span></div>
                <fieldset className="border-0 m-0 p-0 flex flex-col gap-2">
                  <legend className="text-base font-semibold mb-1">Kabari user saat disetujui</legend>
                  <div className="flex items-center gap-3"><Switch checked={a.notify.push} ariaLabel="Push dan halaman Notifikasi"
                    onChange={v => setSettings(s => s && { ...s, approval: { ...s.approval!, notify: { ...s.approval!.notify, push: v } } })} /><span className="text-sm">Push + halaman Notifikasi</span></div>
                  <div className="flex items-center gap-3"><Switch checked={a.notify.email} ariaLabel="Email"
                    onChange={v => setSettings(s => s && { ...s, approval: { ...s.approval!, notify: { ...s.approval!.notify, email: v } } })} /><span className="text-sm">Email</span></div>
                </fieldset>
              </div>
            ) : state === 'loading' ? <Skeleton className="h-[220px] rounded-md" /> : <p className="text-sm text-secondary">Belum ada paket persetujuan.</p>}
          </Card>
        </div>
      </div>
      <ConfirmPasswordModal request={confirm} loading={confirming} onCancel={() => setConfirm(null)} />
    </AdminPage>
  )
}
