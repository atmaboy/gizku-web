/**
 * Config penjualan Premium + aturan murni (tanpa db): kesiapan pembayaran, hak beli, paket & harga, bulan kalender.
 * Disimpan di `goals_tracker_config.premiumSale` (admin_config). Backoffice: /admin/premium.
 */

export type PremiumCopy = { title: string; body: string }
export type SaleMode = 'soon' | 'tester' | 'open'
export type PlanKey = 'm1' | 'm3' | 'm12'
export type SalePlan = { key: PlanKey; months: 1 | 3 | 12; priceIdr: number; active: boolean }
export type PaymentProvider = 'none' | 'placeholder' | 'url_template'
export type SalePlatform = 'android' | 'ios'

export type PremiumSaleConfig = {
  mode: SaleMode
  /** Email tester (lowercase). */
  testers: string[]
  platforms: Record<SalePlatform, boolean>
  copy: { id: PremiumCopy; en: PremiumCopy }
  plans: SalePlan[]
  defaultPlan: PlanKey
  feeIdr: number
  paymentTtlHours: number
  /** Kuota analisa per hari saat Premium (menjadi lantai limit, lihat lib/premiumQuota.ts). */
  premiumDailyQuota: number
  payment: {
    /** Switch "Halaman pembayaran aktif". */
    enabled: boolean
    provider: PaymentProvider
    /** Wajib https dan memuat {orderId}. */
    checkoutUrlTemplate: string
    /** Kosong = `${NEXT_PUBLIC_APP_URL}/pay/return`. */
    returnUrlPrefix: string
    /** Host tambahan yang boleh dimuat di webview pembayaran (domain PG). */
    allowedHosts: string[]
  }
}

export const PLAN_DEFS: { key: PlanKey; months: 1 | 3 | 12 }[] = [
  { key: 'm1', months: 1 }, { key: 'm3', months: 3 }, { key: 'm12', months: 12 },
]

export const DEFAULT_PREMIUM_SALE: PremiumSaleConfig = {
  mode: 'soon',
  testers: [],
  platforms: { android: false, ios: false },
  copy: {
    id: { title: 'Gizku Premium', body: 'Premium akan dijual satu paket dengan tambahan kuota analisa foto. Paketnya masih kami siapkan.' },
    en: { title: 'Gizku Premium', body: "Premium will be sold as one bundle with extra photo-analysis quota. We're still preparing it." },
  },
  plans: [
    { key: 'm1', months: 1, priceIdr: 29000, active: true },
    { key: 'm3', months: 3, priceIdr: 79000, active: true },
    { key: 'm12', months: 12, priceIdr: 249000, active: true },
  ],
  defaultPlan: 'm12',
  feeIdr: 0,
  paymentTtlHours: 24,
  premiumDailyQuota: 10,
  payment: { enabled: false, provider: 'none', checkoutUrlTemplate: '', returnUrlPrefix: '', allowedHosts: [] },
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
const str = (v: unknown, d: string) => (typeof v === 'string' && v.trim() ? v : d)
const strOrEmpty = (v: unknown, d: string) => (typeof v === 'string' ? v.trim() : d)
const strList = (v: unknown, d: string[]) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map(x => x.trim().toLowerCase()).filter(Boolean) : d

/** Fail-safe: field hilang/rusak jatuh ke default; nilai mode tak dikenal = 'soon'. */
export function mergePremiumSale(raw: unknown): PremiumSaleConfig {
  const d = DEFAULT_PREMIUM_SALE
  const r = isObj(raw) ? raw : {}
  const copy = isObj(r.copy) ? r.copy : {}
  const lang = (k: 'id' | 'en'): PremiumCopy => {
    const c = isObj(copy[k]) ? copy[k] as Record<string, unknown> : {}
    return { title: str(c.title, d.copy[k].title), body: str(c.body, d.copy[k].body) }
  }
  const rawPlans = Array.isArray(r.plans) ? r.plans.filter(isObj) : []
  const plans: SalePlan[] = PLAN_DEFS.map(def => {
    const p = rawPlans.find(x => x.key === def.key)
    const dp = d.plans.find(x => x.key === def.key)!
    return { key: def.key, months: def.months, priceIdr: Math.round(num(p?.priceIdr, dp.priceIdr)), active: bool(p?.active, dp.active) }
  })
  const pf = isObj(r.platforms) ? r.platforms : {}
  const pay = isObj(r.payment) ? r.payment : {}
  const provider: PaymentProvider = pay.provider === 'placeholder' || pay.provider === 'url_template' ? pay.provider : 'none'
  return {
    mode: r.mode === 'tester' || r.mode === 'open' ? r.mode : 'soon',
    testers: strList(r.testers, d.testers),
    platforms: { android: bool(pf.android, d.platforms.android), ios: bool(pf.ios, d.platforms.ios) },
    copy: { id: lang('id'), en: lang('en') },
    plans,
    defaultPlan: PLAN_DEFS.some(x => x.key === r.defaultPlan) ? r.defaultPlan as PlanKey : d.defaultPlan,
    feeIdr: Math.max(0, Math.round(num(r.feeIdr, d.feeIdr))),
    paymentTtlHours: num(r.paymentTtlHours, d.paymentTtlHours),
    premiumDailyQuota: Math.round(num(r.premiumDailyQuota, d.premiumDailyQuota)),
    payment: {
      enabled: bool(pay.enabled, d.payment.enabled),
      provider,
      checkoutUrlTemplate: strOrEmpty(pay.checkoutUrlTemplate, d.payment.checkoutUrlTemplate),
      returnUrlPrefix: strOrEmpty(pay.returnUrlPrefix, d.payment.returnUrlPrefix),
      allowedHosts: strList(pay.allowedHosts, d.payment.allowedHosts),
    },
  }
}

export const CHECKOUT_URL_RE = /^https:\/\/[^\s]+\{orderId\}/

/** Pesan error bila config penjualan tidak boleh disimpan, atau null. */
export function validatePremiumSale(s: PremiumSaleConfig): string | null {
  for (const p of s.plans) {
    if (!Number.isInteger(p.priceIdr) || p.priceIdr < 1000) return `Harga paket ${p.months} bulan harus bilangan bulat ≥ Rp1.000`
  }
  const active = s.plans.filter(p => p.active)
  if (s.mode !== 'soon' && active.length === 0) return 'Minimal satu paket harus aktif kalau status pembelian bukan Segera hadir'
  if (active.length > 0 && !active.some(p => p.key === s.defaultPlan)) return 'Paket terpilih awal harus salah satu paket yang aktif'
  if (!Number.isInteger(s.feeIdr) || s.feeIdr < 0 || s.feeIdr > 100_000) return 'Biaya layanan harus 0–100.000'
  if (!(s.paymentTtlHours >= 1 && s.paymentTtlHours <= 168) || !Number.isInteger(s.paymentTtlHours)) return 'Batas waktu bayar harus 1–168 jam'
  if (!Number.isInteger(s.premiumDailyQuota) || s.premiumDailyQuota < 1 || s.premiumDailyQuota > 1000) return 'Kuota analisa Premium harus 1–1.000 per hari'
  const url = s.payment.checkoutUrlTemplate
  if (url && !CHECKOUT_URL_RE.test(url)) return 'URL halaman pembayaran harus https:// dan memuat {orderId}'
  if (s.payment.returnUrlPrefix && !/^https:\/\/[^\s]+$/.test(s.payment.returnUrlPrefix)) return 'URL kembali ke app harus diawali https://'
  if (s.payment.allowedHosts.some(h => !/^[a-z0-9.-]+$/.test(h))) return 'Host yang diizinkan hanya berisi huruf, angka, titik, dan strip'
  if (s.testers.some(e => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) return 'Ada email tester yang formatnya tidak valid'
  if (!s.copy.id.title.trim() || !s.copy.en.title.trim()) return 'Judul sheet Premium wajib diisi'
  return null
}

export type Readiness = { ready: true } | { ready: false; reason: 'disabled' | 'no_provider' | 'bad_url' }

/**
 * Kesiapan pembayaran (dipakai di checkout dan backoffice). `placeholder` hanya sah bila `sandbox` (env PAYMENT_SANDBOX=1),
 * di production dianggap tanpa provider. `adapterReady` untuk PG asli (cek kredensial env) menyusul.
 */
export function paymentReadiness(s: PremiumSaleConfig, opts: { sandbox: boolean }): Readiness {
  const p = s.payment
  if (!p.enabled) return { ready: false, reason: 'disabled' }
  if (p.provider === 'none' || (p.provider === 'placeholder' && !opts.sandbox)) return { ready: false, reason: 'no_provider' }
  if (!CHECKOUT_URL_RE.test(p.checkoutUrlTemplate)) return { ready: false, reason: 'bad_url' }
  return { ready: true }
}

/** Hak beli per user: mode open atau tester (email terdaftar), dan platform request aktif. */
export function canBuy(s: PremiumSaleConfig, who: { email: string | null; platform: string | null }): boolean {
  if (who.platform !== 'android' && who.platform !== 'ios') return false
  if (!s.platforms[who.platform]) return false
  if (s.mode === 'open') return true
  if (s.mode === 'tester') return !!who.email && s.testers.includes(who.email.trim().toLowerCase())
  return false
}

export type PlanView = { key: PlanKey; months: number; priceIdr: number; perMonthIdr: number; savePct: number }

/** Paket aktif untuk app. savePct = round((1 − harga / (harga 1 bulan × bulan)) × 100), 0 bila tidak hemat. */
export function planViews(s: PremiumSaleConfig): PlanView[] {
  const base = s.plans.find(p => p.key === 'm1')?.priceIdr ?? 0
  return s.plans.filter(p => p.active).map(p => {
    const pct = base > 0 && p.months > 1 ? Math.round((1 - p.priceIdr / (base * p.months)) * 100) : 0
    return { key: p.key, months: p.months, priceIdr: p.priceIdr, perMonthIdr: Math.round(p.priceIdr / p.months), savePct: Math.max(0, pct) }
  })
}

/** Harga per bulan termurah dari paket aktif ("mulai Rp20.750/bulan"), atau null. */
export function fromPriceIdr(s: PremiumSaleConfig): number | null {
  const v = planViews(s)
  return v.length ? Math.min(...v.map(p => p.perMonthIdr)) : null
}

const WIB = 7 * 3600_000

/**
 * Tambah `n` bulan KALENDER di zona Asia/Jakarta (13 Nov + 1 = 13 Des; 31 Jan + 1 = 28/29 Feb), jam tetap.
 */
export function addCalendarMonths(from: Date, n: number): Date {
  const w = new Date(from.getTime() + WIB)
  const total = w.getUTCMonth() + n
  const year = w.getUTCFullYear() + Math.floor(total / 12)
  const month = ((total % 12) + 12) % 12
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const day = Math.min(w.getUTCDate(), lastDay)
  return new Date(Date.UTC(year, month, day, w.getUTCHours(), w.getUTCMinutes(), w.getUTCSeconds(), w.getUTCMilliseconds()) - WIB)
}

/** Premium baru mulai dari tanggal berakhir yang sekarang bila masih Premium, kalau tidak dari `now`. */
export function premiumPeriod(now: Date, currentUntil: Date | null, months: number): { start: Date; end: Date } {
  const start = currentUntil && currentUntil.getTime() > now.getTime() ? currentUntil : now
  return { start, end: addCalendarMonths(start, months) }
}

/** Host dari URL, atau null. */
export function hostOf(url: string): string | null {
  try { return new URL(url).host.toLowerCase() } catch { return null }
}
