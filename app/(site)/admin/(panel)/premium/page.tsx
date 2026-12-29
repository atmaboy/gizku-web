'use client'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import Link from 'next/link'
import { CreditCard, Crown, Lock, Shield, ShieldCheck, Smartphone, Tags } from 'lucide-react'
import AdminPage from '@/components/admin/shell/AdminPage'
import ConfirmPasswordModal, { type ConfirmRequest } from '@/components/admin/ConfirmPasswordModal'
import { Alert, Badge, Button, Card, FormField, Input, Select, Skeleton, Switch, Textarea } from '@/components/admin/ui'
import {
  paymentReadiness, planViews, approvalOnly, type PaymentProvider, type PremiumSaleConfig, type SalePlan, type Readiness, type SaleMode,
} from '@/lib/premiumSale'
import { cn } from '@/lib/utils'

type Overview = { sale: PremiumSaleConfig; readiness: Readiness; sandbox: boolean; defaultReturnUrl: string }
type SaveResult = { ok: true; data: Overview } | { ok: false; status: number; error: string }

const MODES: { key: SaleMode; title: string; sub: string }[] = [
  { key: 'soon', title: 'Segera hadir', sub: 'Tombol Aktifkan membuka info + Ingatkan saya' },
  { key: 'tester', title: 'Tester saja', sub: 'Hanya email tester yang melihat paket' },
  { key: 'open', title: 'Dibuka', sub: 'Semua user di platform aktif melihat paket yang aktif' },
]
const cap = (k: string) => k.charAt(0).toUpperCase() + k.slice(1)
const planName = (p: SalePlan) => (p.kind === 'approval' ? `${cap(p.key)} ${p.duration.value} hari` : `${p.duration.value} bulan`)
const DAYS_TOOLTIP = 'User meminta paket di app, admin menyetujui di Permintaan Paket. Tanpa pembayaran.'
const PAY_TOOLTIP = 'User membayar lewat Payment Gateway. Premium aktif setelah pembayaran terkonfirmasi.'
const rp = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`

async function postPatch(patch: Record<string, unknown>, adminPassword: string): Promise<SaveResult> {
  try {
    const r = await fetch('/api/admin/premium?action=update_config', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ patch, adminPassword }),
    })
    const d = await r.json().catch(() => ({}))
    return r.ok ? { ok: true, data: d } : { ok: false, status: r.status, error: d.error ?? 'Terjadi kesalahan' }
  } catch { return { ok: false, status: 0, error: 'Gagal menghubungi server' } }
}

function readinessText(r: Readiness): { title: string; body: string } {
  if (r.ready) return { title: 'Siap dipakai', body: 'Tombol Bayar membuka halaman Payment Gateway di webview.' }
  const why = { disabled: 'Halaman pembayaran nonaktif.', no_provider: 'Provider pembayaran belum dipilih atau belum siap.', bad_url: 'URL harus https:// dan memuat {orderId}.' }[r.reason]
  return { title: 'Belum siap', body: `${why} User melihat halaman Pembayaran belum tersedia, tidak ada pesanan atau tagihan yang dibuat.` }
}

export default function PremiumPackagesPage() {
  const [saved, setSaved] = useState<Overview | null>(null)
  const [sale, setSale] = useState<PremiumSaleConfig | null>(null)
  const [testersText, setTestersText] = useState('')
  const [hostsText, setHostsText] = useState('')
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [confirming, setConfirming] = useState(false)

  function load(d: Overview) {
    setSaved(d); setSale(structuredClone(d.sale))
    setTestersText(d.sale.testers.join(', ')); setHostsText(d.sale.payment.allowedHosts.join(', '))
  }
  useEffect(() => { fetch('/api/admin/premium').then(r => r.json()).then(load).catch(() => toast.error('Gagal memuat data')) }, [])

  const local = useMemo<Readiness | null>(() => (sale && saved ? paymentReadiness(sale, { sandbox: saved.sandbox }) : null), [sale, saved])
  if (!sale || !saved || !local) {
    return (
      <AdminPage title="Paket Premium" breadcrumb={[{ label: 'Paket Premium' }]}>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 flex flex-col gap-5">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[220px] rounded-md" />)}</div>
          <div className="xl:col-span-4 flex flex-col gap-5">{[0, 1].map(i => <Skeleton key={i} className="h-[200px] rounded-md" />)}</div>
        </div>
      </AdminPage>
    )
  }

  const set = (fn: (c: PremiumSaleConfig) => void) => setSale(prev => { const n = structuredClone(prev!); fn(n); return n })
  const parseList = (t: string) => t.split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean)

  function save(patch: Record<string, unknown>, title: string) {
    setConfirm({
      title, message: 'Perubahan langsung berlaku di app tanpa rilis ulang. Pesanan yang sudah dibuat tidak berubah.', confirmLabel: 'Simpan', severity: 'green',
      onConfirm: async (pwd: string) => {
        setConfirming(true)
        const res = await postPatch(patch, pwd)
        setConfirming(false)
        if (res.ok) { toast.success('Berhasil'); setConfirm(null); load(res.data) }
        else { toast.error(res.error); if (res.status !== 401) setConfirm(null) }
      },
    })
  }
  const footer = (onClick: () => void) => <div className="flex justify-end"><Button icon={Lock} className="max-lg:w-full" onClick={onClick}>Simpan</Button></div>

  const base = sale.plans.find(p => p.key === 'm1')?.priceIdr ?? 0
  const savePct = (p: SalePlan) => (p.kind === 'paid' && base > 0 && p.duration.value > 1 ? Math.max(0, Math.round((1 - p.priceIdr / (base * p.duration.value)) * 100)) : 0)
  const preview = planViews(sale)
  const onlyApproval = approvalOnly(sale)
  const paidNames = sale.plans.filter(p => p.kind === 'paid').map(p => p.duration.value)
  const paidSoonLabel = `${paidNames.slice(0, -1).join(', ')} & ${paidNames[paidNames.length - 1]} bulan`
  const setPlan = (key: string, fn: (p: SalePlan) => void) => set(c => { fn(c.plans.find(x => x.key === key)!) })
  const rd = readinessText(local)
  const serverNotReady = local.ready && !saved.readiness.ready && JSON.stringify(sale.payment) === JSON.stringify(saved.sale.payment)
  const modeLabel = { soon: 'Segera hadir', tester: 'Tester saja', open: 'Dibuka' }[saved.sale.mode]
  const providerOptions: { value: PaymentProvider; label: string; disabled?: boolean }[] = [
    { value: 'none', label: 'Belum dipilih' },
    { value: 'url_template', label: 'URL template (webhook bertanda tangan)' },
    { value: 'placeholder', label: saved.sandbox ? 'Placeholder (staging)' : 'Placeholder (hanya staging)', disabled: !saved.sandbox },
  ]

  return (
    <AdminPage
      title="Paket Premium"
      breadcrumb={[{ label: 'Paket Premium' }]}
      actions={
        <span className="flex items-center gap-2">
          <Badge variant={saved.sale.mode === 'open' ? 'soft' : saved.sale.mode === 'tester' ? 'honeysoft' : 'light'}>{modeLabel}</Badge>
          <Badge variant={saved.readiness.ready ? 'success' : 'light'}>{saved.readiness.ready ? 'Pembayaran siap' : 'Pembayaran belum siap'}</Badge>
        </span>
      }
    >
      <Alert variant="light" icon={Shield}>Perubahan harga hanya berlaku untuk pesanan baru. Setiap perubahan wajib dikonfirmasi dengan password admin.</Alert>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 max-lg:gap-4 items-start">
        <div className="xl:col-span-8 flex flex-col gap-5 max-lg:gap-4 min-w-0">
          {/* 1. Status pembelian */}
          <Card outline="brand" icon={Crown} title="Status Pembelian" subtitle="Siapa yang melihat tombol beli di app."
            footer={footer(() => save({ mode: sale.mode, testers: parseList(testersText), platforms: sale.platforms }, 'Simpan status pembelian?'))}>
            <div className="flex flex-col gap-4">
              <div role="radiogroup" aria-label="Status pembelian" className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {MODES.map(m => (
                  <button key={m.key} type="button" role="radio" aria-checked={sale.mode === m.key} onClick={() => set(c => { c.mode = m.key })}
                    className={cn('text-left rounded-md px-3.5 py-3 flex gap-2.5 items-start border', sale.mode === m.key ? 'border-2 border-brand bg-green-100' : 'border-border-strong bg-surface')}>
                    <span className={cn('mt-0.5 size-4 rounded-full shrink-0 bg-white', sale.mode === m.key ? 'border-[5px] border-brand' : 'border-[1.5px] border-ink-500')} />
                    <span><span className="block text-base font-semibold text-primary">{m.title}</span><span className="block text-sm text-ink-900 mt-0.5">{m.sub}</span></span>
                  </button>
                ))}
              </div>
              {sale.mode === 'tester' && (
                <FormField label="Email tester" htmlFor="pr-testers" help='Pisahkan dengan koma. User lain tetap melihat "Segera hadir".'>
                  <Textarea id="pr-testers" rows={2} value={testersText} onChange={e => setTestersText(e.target.value)} />
                </FormField>
              )}
              <fieldset className="border-0 m-0 p-0">
                <legend className="text-base font-semibold text-primary mb-1.5">Platform</legend>
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-3 p-2.5 border border-border rounded-md">
                    <Switch checked={sale.platforms.android} onChange={v => set(c => { c.platforms.android = v })} ariaLabel="Android" />
                    <div><div className="text-base font-semibold">Android</div><div className="text-sm text-secondary">Webview Payment Gateway. Lihat catatan kepatuhan.</div></div>
                  </div>
                  <div className="flex items-center gap-3 p-2.5 border border-border rounded-md">
                    <Switch checked={sale.platforms.ios} onChange={v => set(c => { c.platforms.ios = v })} ariaLabel="iOS" />
                    <div><div className="text-base font-semibold">iOS</div><div className="text-sm text-warning-text">Biarkan mati sampai In-App Purchase tersedia.</div></div>
                  </div>
                </div>
              </fieldset>
            </div>
          </Card>

          {/* 2. Daftar paket */}
          <Card outline="brand" icon={Tags} title="Daftar Paket" subtitle="Semua paket Premium di satu tempat: berbayar atau lewat persetujuan admin."
            footer={footer(() => save({ plans: sale.plans, defaultPlan: sale.defaultPlan }, 'Simpan daftar paket?'))}>
            <div className="flex flex-col gap-3">
              {onlyApproval && (
                <Alert variant="info" icon={ShieldCheck}>
                  Hanya paket persetujuan yang aktif. Di app tampil sebagai satu-satunya paket, paket berbayar ditandai Segera. Pembayaran tidak dipakai.
                </Alert>
              )}
              <div className="overflow-x-auto">
                <table className="tabel-tumpuk w-full min-w-[680px] border-collapse text-base">
                  <thead>
                    <tr className="text-left text-secondary text-xs uppercase tracking-wide">
                      <th className="p-1.5 font-semibold">Aktif</th><th className="p-1.5 font-semibold">Paket</th><th className="p-1.5 font-semibold">Cara aktif</th>
                      <th className="p-1.5 font-semibold">Durasi</th><th className="p-1.5 font-semibold">Harga (Rp)</th>
                      <th className="p-1.5 font-semibold">Per bulan</th><th className="p-1.5 font-semibold">Label hemat</th><th className="p-1.5 font-semibold">Terpilih awal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sale.plans.map(p => {
                      const pct = savePct(p)
                      const appr = p.kind === 'approval'
                      const name = planName(p)
                      return (
                        <tr key={p.key} className={cn('border-t border-border', appr && 'bg-grey-50')}>
                          <td data-label="Aktif" className="p-1.5"><Switch checked={p.active} onChange={v => setPlan(p.key, x => { x.active = v })} ariaLabel={`Aktifkan paket ${name}`} /></td>
                          <td data-label="Paket" className="p-1.5 font-semibold">{appr ? cap(p.key) : name}</td>
                          <td data-label="Cara aktif" className="p-1.5">
                            {appr ? (
                              <span title={DAYS_TOOLTIP} className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full bg-success-tint text-success"><ShieldCheck size={14} aria-hidden />Persetujuan admin</span>
                            ) : (
                              <span title={PAY_TOOLTIP} className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full bg-grey-100 text-ink-900"><CreditCard size={14} aria-hidden />Bayar</span>
                            )}
                          </td>
                          <td data-label="Durasi" className="p-1.5">
                            {appr ? (
                              <span className="inline-flex items-center gap-1.5">
                                <Input type="number" inputMode="numeric" min={1} max={365} className="w-[68px]" aria-label={`Durasi ${name} (hari)`} value={p.duration.value}
                                  onChange={e => setPlan(p.key, x => { x.duration.value = Math.round(Number(e.target.value) || 0) })} />
                                <span className="text-sm text-ink-900">hari</span>
                              </span>
                            ) : <span className="text-ink-900">{p.duration.value} bulan kalender</span>}
                          </td>
                          <td data-label="Harga (Rp)" className="p-1.5">
                            {appr ? (
                              <Input readOnly aria-label={`Harga ${name}`} className="w-[104px] bg-muted text-secondary" value="0 · Gratis" />
                            ) : (
                              <Input type="number" inputMode="numeric" className="w-[104px]" aria-label={`Harga ${name}`} value={p.priceIdr}
                                onChange={e => setPlan(p.key, x => { x.priceIdr = Math.round(Number(e.target.value) || 0) })} />
                            )}
                          </td>
                          <td data-label="Per bulan" className="p-1.5 text-ink-900">{appr ? '-' : `${rp(p.priceIdr / p.duration.value)}/bulan`}</td>
                          <td data-label="Label hemat" className="p-1.5">{!appr && pct > 0 ? `Hemat ${pct}%` : '-'}</td>
                          <td data-label="Terpilih awal" className="p-1.5"><input type="radio" name="defplan" aria-label={`Terpilih awal ${name}`} checked={sale.defaultPlan === p.key}
                            onChange={() => set(c => { c.defaultPlan = p.key })} className="size-[18px] accent-green-700" /></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-sm text-secondary leading-relaxed">
                Label hemat dihitung otomatis dari harga 1 bulan. Paket yang dimatikan tidak tampil di app. Paket yang sedang berjalan tidak berubah.
                Paket persetujuan masuk ke <Link href="/admin/premium/requests" className="text-link font-semibold underline">Permintaan paket</Link>.
              </p>
            </div>
          </Card>

          {/* 3. Pembayaran */}
          <Card outline="brand" icon={CreditCard} title="Pembayaran" subtitle="Pengaman: app hanya membuka halaman pembayaran kalau semua syarat ini terpenuhi."
            footer={footer(() => save({
              feeIdr: sale.feeIdr, paymentTtlHours: sale.paymentTtlHours, premiumDailyQuota: sale.premiumDailyQuota,
              payment: { ...sale.payment, allowedHosts: parseList(hostsText) },
            }, 'Simpan pengaturan pembayaran?'))}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2 flex flex-col gap-3">
                <div className="flex items-center gap-3 p-2.5 border border-border rounded-md">
                  <Switch checked={sale.payment.enabled} onChange={v => set(c => { c.payment.enabled = v })} ariaLabel="Halaman pembayaran aktif" />
                  <div><div className="text-base font-semibold">Halaman pembayaran aktif</div><div className="text-sm text-secondary">Matikan kalau Payment Gateway sedang bermasalah.</div></div>
                </div>
                <div role="status" className={cn('flex items-start gap-2.5 px-3.5 py-3 rounded-md border text-sm leading-normal', local.ready ? 'bg-green-100 border-grey-200 text-success' : 'bg-warning-tint border-warning-border text-ink-900')}>
                  <span className={cn('mt-1.5 size-2.5 rounded-full shrink-0', local.ready ? 'bg-brand' : 'bg-warning')} />
                  <div><strong className="font-semibold">{rd.title}</strong><div>{rd.body}</div>
                    {serverNotReady && <div className="mt-1 text-warning-text">Server belum siap untuk provider ini (kredensial env belum diatur), jadi user tetap melihat &quot;Pembayaran belum tersedia&quot;.</div>}
                  </div>
                </div>
              </div>
              <FormField label="Provider" htmlFor="pr-provider" help="Kredensial PG disimpan di env server, bukan di form ini.">
                <Select id="pr-provider" value={sale.payment.provider} onChange={e => set(c => { c.payment.provider = e.target.value as PaymentProvider })}>
                  {providerOptions.map(o => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
                </Select>
              </FormField>
              <FormField label="Biaya layanan (Rp)" htmlFor="pr-fee" help='0 = tampil "Gratis" di ringkasan.'>
                <Input id="pr-fee" type="number" inputMode="numeric" value={sale.feeIdr} onChange={e => set(c => { c.feeIdr = Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
              </FormField>
              <FormField label="Batas waktu bayar (jam)" htmlFor="pr-ttl" help="Lewat batas ini pesanan jadi Kedaluwarsa.">
                <Input id="pr-ttl" type="number" inputMode="numeric" value={sale.paymentTtlHours} onChange={e => set(c => { c.paymentTtlHours = Math.round(Number(e.target.value) || 0) })} />
              </FormField>
              <FormField label="Kuota analisa Premium per hari" htmlFor="pr-quota" help="Paket gratis: dari Request Limit (limit global).">
                <Input id="pr-quota" type="number" inputMode="numeric" value={sale.premiumDailyQuota} onChange={e => set(c => { c.premiumDailyQuota = Math.round(Number(e.target.value) || 0) })} />
              </FormField>
              <FormField className="md:col-span-2" label="URL halaman pembayaran" htmlFor="pr-url"
                help="Isi setelah Payment Gateway terhubung. Selama kosong, app menampilkan halaman Pembayaran belum tersedia. Wajib https:// dan memuat {orderId}.">
                <Input id="pr-url" type="url" className="font-mono text-[13px]" placeholder="https://…/checkout/{orderId}" value={sale.payment.checkoutUrlTemplate}
                  onChange={e => set(c => { c.payment.checkoutUrlTemplate = e.target.value.trim() })} />
              </FormField>
              <FormField className="md:col-span-2" label="URL kembali ke app" htmlFor="pr-ret"
                help="Saat webview membuka URL ini, app menutup webview lalu mengecek status pesanan ke server. Kosong = bawaan.">
                <Input id="pr-ret" type="url" className="font-mono text-[13px]" placeholder={saved.defaultReturnUrl} value={sale.payment.returnUrlPrefix}
                  onChange={e => set(c => { c.payment.returnUrlPrefix = e.target.value.trim() })} />
              </FormField>
              <FormField className="md:col-span-2" label="Host tambahan yang boleh dimuat di webview" htmlFor="pr-hosts"
                help="Domain Payment Gateway (mis. halaman bank 3DS), pisahkan dengan koma. Host halaman pembayaran dan URL kembali otomatis ikut.">
                <Input id="pr-hosts" className="font-mono text-[13px]" placeholder="pay.example.com, app.sandbox.example.com" value={hostsText} onChange={e => setHostsText(e.target.value)} />
              </FormField>
            </div>
          </Card>
        </div>

        <div className="xl:col-span-4 flex flex-col gap-5 max-lg:gap-4 min-w-0">
          <Card icon={Smartphone} title="Pratinjau di app" subtitle="Daftar paket seperti yang dilihat user.">
            <div className="flex flex-col gap-2">
              {preview.map(p => (
                <div key={p.key} className={cn('flex items-center gap-2.5 px-3 py-2.5 rounded-xl border', p.key === sale.defaultPlan ? 'border-2 border-brand bg-green-100' : 'border-border bg-surface')}>
                  <div className="flex-1 min-w-0">
                    {p.kind === 'approval' ? (
                      <>
                        <div className="text-base font-semibold">{cap(p.key)} {p.durationDays} hari</div>
                        <div className="text-xs text-secondary inline-flex items-center gap-1"><ShieldCheck size={12} aria-hidden />Perlu persetujuan</div>
                      </>
                    ) : (
                      <>
                        <div className="text-base font-semibold">{p.months} bulan {p.savePct > 0 && <span className="text-[11px] font-bold px-1.5 py-px rounded-full bg-success-tint text-success">Hemat {p.savePct}%</span>}</div>
                        <div className="text-xs text-secondary">{rp(p.perMonthIdr)}/bulan</div>
                      </>
                    )}
                  </div>
                  <div className="text-base font-bold">{p.kind === 'approval' ? 'Gratis' : rp(p.priceIdr)}</div>
                </div>
              ))}
              {onlyApproval && (
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-border-strong text-sm text-secondary">
                  <Lock size={14} aria-hidden />{paidSoonLabel} · Segera
                </div>
              )}
              {preview.length === 0 && <p className="text-sm text-danger-text">Tidak ada paket aktif. Tombol Aktifkan di app akan kembali ke &quot;Segera hadir&quot;.</p>}
            </div>
          </Card>
          <Card icon={Shield} title="Catatan kepatuhan">
            <div className="text-sm leading-relaxed text-ink-900 flex flex-col gap-2">
              <p>Google Play mewajibkan Google Play Billing untuk langganan digital. Pembayaran lewat webview Payment Gateway hanya diizinkan lewat program User Choice Billing (Indonesia termasuk), dengan Google Play Billing tetap ditawarkan berdampingan.</p>
              <p>App Store mewajibkan In-App Purchase untuk iOS.</p>
            </div>
          </Card>
        </div>
      </div>
      <ConfirmPasswordModal request={confirm} loading={confirming} onCancel={() => setConfirm(null)} />
    </AdminPage>
  )
}
