'use client'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { CreditCard, Crown, Lock, Shield, Smartphone, Tags } from 'lucide-react'
import AdminPage from '@/components/admin/shell/AdminPage'
import ConfirmPasswordModal, { type ConfirmRequest } from '@/components/admin/ConfirmPasswordModal'
import { Alert, Badge, Button, Card, FormField, Input, Select, Skeleton, Switch, Textarea } from '@/components/admin/ui'
import {
  paymentReadiness, planViews, type PaymentProvider, type PlanKey, type PremiumSaleConfig, type Readiness, type SaleMode,
} from '@/lib/premiumSale'
import { cn } from '@/lib/utils'

type Overview = { sale: PremiumSaleConfig; readiness: Readiness; sandbox: boolean; defaultReturnUrl: string }
type SaveResult = { ok: true; data: Overview } | { ok: false; status: number; error: string }

const MODES: { key: SaleMode; title: string; sub: string }[] = [
  { key: 'soon', title: 'Segera hadir', sub: 'Tombol Aktifkan membuka info + Ingatkan saya' },
  { key: 'tester', title: 'Tester saja', sub: 'Hanya email tester yang bisa membeli' },
  { key: 'open', title: 'Dibuka', sub: 'Semua user di platform yang aktif bisa membeli' },
]
const PLAN_NAME: Record<PlanKey, string> = { m1: '1 bulan', m3: '3 bulan', m12: '12 bulan' }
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
  const savePct = (p: { months: number; priceIdr: number }) => (base > 0 && p.months > 1 ? Math.max(0, Math.round((1 - p.priceIdr / (base * p.months)) * 100)) : 0)
  const preview = planViews(sale)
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
                    className={cn('text-left rounded-md px-3.5 py-3 flex gap-2.5 items-start border', sale.mode === m.key ? 'border-2 border-brand bg-green-50' : 'border-border-strong bg-surface')}>
                    <span className={cn('mt-0.5 size-4 rounded-full shrink-0 bg-white', sale.mode === m.key ? 'border-[5px] border-brand' : 'border-[1.5px] border-sand-400')} />
                    <span><span className="block text-base font-semibold text-primary">{m.title}</span><span className="block text-sm text-bark-700 mt-0.5">{m.sub}</span></span>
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
                    <div><div className="text-base font-semibold">iOS</div><div className="text-sm text-honey-700">Biarkan mati sampai In-App Purchase tersedia.</div></div>
                  </div>
                </div>
              </fieldset>
            </div>
          </Card>

          {/* 2. Daftar paket */}
          <Card outline="brand" icon={Tags} title="Daftar Paket" subtitle="Sekali bayar, tanpa perpanjangan otomatis. Masa aktif = bulan kalender."
            footer={footer(() => save({ plans: sale.plans, defaultPlan: sale.defaultPlan }, 'Simpan daftar paket?'))}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse text-base">
                <thead>
                  <tr className="text-left text-secondary text-xs uppercase tracking-wide">
                    <th className="p-2 font-semibold">Aktif</th><th className="p-2 font-semibold">Paket</th><th className="p-2 font-semibold">Harga (Rp)</th>
                    <th className="p-2 font-semibold">Per bulan</th><th className="p-2 font-semibold">Label hemat</th><th className="p-2 font-semibold">Terpilih awal</th>
                  </tr>
                </thead>
                <tbody>
                  {sale.plans.map(p => {
                    const pct = savePct(p)
                    return (
                      <tr key={p.key} className="border-t border-border">
                        <td className="p-2.5"><Switch checked={p.active} onChange={v => set(c => { c.plans.find(x => x.key === p.key)!.active = v })} ariaLabel={`Aktifkan paket ${PLAN_NAME[p.key]}`} /></td>
                        <td className="p-2.5 font-semibold">{PLAN_NAME[p.key]}</td>
                        <td className="p-2.5"><Input type="number" inputMode="numeric" className="w-[130px]" aria-label={`Harga ${PLAN_NAME[p.key]}`} value={p.priceIdr}
                          onChange={e => set(c => { c.plans.find(x => x.key === p.key)!.priceIdr = Math.round(Number(e.target.value) || 0) })} /></td>
                        <td className="p-2.5 text-bark-700">{rp(p.priceIdr / p.months)}/bulan</td>
                        <td className="p-2.5">{pct > 0 ? `Hemat ${pct}%` : '-'}</td>
                        <td className="p-2.5"><input type="radio" name="defplan" aria-label={`Terpilih awal ${PLAN_NAME[p.key]}`} checked={sale.defaultPlan === p.key}
                          onChange={() => set(c => { c.defaultPlan = p.key })} className="size-[18px] accent-[#3d7833]" /></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <p className="mt-1.5 text-sm text-secondary">Label hemat dihitung otomatis dari harga 1 bulan. Paket yang dimatikan tidak tampil di app; pesanan lama tidak berubah.</p>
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
                <div role="status" className={cn('flex items-start gap-2.5 px-3.5 py-3 rounded-md border text-sm leading-normal', local.ready ? 'bg-green-50 border-green-200 text-green-800' : 'bg-honey-50 border-honey-300 text-bark-800')}>
                  <span className={cn('mt-1.5 size-2.5 rounded-full shrink-0', local.ready ? 'bg-brand' : 'bg-honey-500')} />
                  <div><strong className="font-semibold">{rd.title}</strong><div>{rd.body}</div>
                    {serverNotReady && <div className="mt-1 text-honey-700">Server belum siap untuk provider ini (kredensial env belum diatur), jadi user tetap melihat &quot;Pembayaran belum tersedia&quot;.</div>}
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
                <div key={p.key} className={cn('flex items-center gap-2.5 px-3 py-2.5 rounded-xl border', p.key === sale.defaultPlan ? 'border-2 border-brand bg-green-50' : 'border-border bg-surface')}>
                  <div className="flex-1 min-w-0">
                    <div className="text-base font-semibold">{PLAN_NAME[p.key]} {p.savePct > 0 && <span className="text-[11px] font-bold px-1.5 py-px rounded-full bg-honey-500 text-primary">Hemat {p.savePct}%</span>}</div>
                    <div className="text-xs text-secondary">{rp(p.perMonthIdr)}/bulan</div>
                  </div>
                  <div className="text-base font-bold">{rp(p.priceIdr)}</div>
                </div>
              ))}
              {preview.length === 0 && <p className="text-sm text-rose-600">Tidak ada paket aktif. Tombol Aktifkan di app akan kembali ke &quot;Segera hadir&quot;.</p>}
            </div>
          </Card>
          <Card icon={Shield} title="Catatan kepatuhan">
            <div className="text-sm leading-relaxed text-bark-700 flex flex-col gap-2">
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
