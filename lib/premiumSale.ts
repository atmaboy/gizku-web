/**
 * Config penjualan Premium + aturan murni (tanpa db): kesiapan pembayaran, hak beli, paket & harga, bulan kalender.
 * Disimpan di `goals_tracker_config.premiumSale` (admin_config). Backoffice: /admin/premium.
 */

export type PremiumCopy = { title: string; body: string }
export type SaleMode = 'soon' | 'tester' | 'open'
/** 'paid' = bayar lewat Payment Gateway; 'approval' = gratis, aktif setelah disetujui admin (mis. Trial). */
export type PlanKind = 'paid' | 'approval'
/** String bebas (huruf kecil/angka/underscore, maks 20): paket persetujuan lain cukup jadi baris baru di Daftar Paket. */
export type PlanKey = string
export type PlanDuration = { unit: 'month' | 'day'; value: number }
export type ApprovalSettings = {
  /** Jeda minta lagi setelah ditolak (hari). */
  cooldownDays: number
  oncePerUser: boolean
  feedback: { enabled: boolean; day: number; beforeEnd: number }
  notify: { push: boolean; email: boolean }
}
export type SalePlan = {
  key: PlanKey
  kind: PlanKind
  active: boolean
  /** Paket persetujuan selalu 0. */
  priceIdr: number
  duration: PlanDuration
  approval?: ApprovalSettings
}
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

export const PLAN_KEY_RE = /^[a-z0-9_]{1,20}$/
export const PAID_DEFS: { key: PlanKey; months: number }[] = [{ key: 'm1', months: 1 }, { key: 'm3', months: 3 }, { key: 'm12', months: 12 }]
export const DEFAULT_APPROVAL: ApprovalSettings = {
  cooldownDays: 30, oncePerUser: true,
  feedback: { enabled: true, day: 3, beforeEnd: 2 },
  notify: { push: true, email: true },
}

export const DEFAULT_PREMIUM_SALE: PremiumSaleConfig = {
  mode: 'soon',
  testers: [],
  platforms: { android: false, ios: false },
  copy: {
    id: { title: 'Gizku Premium', body: 'Premium akan dijual satu paket dengan tambahan kuota analisa foto. Paketnya masih kami siapkan.' },
    en: { title: 'Gizku Premium', body: "Premium will be sold as one bundle with extra photo-analysis quota. We're still preparing it." },
  },
  plans: [
    { key: 'm1', kind: 'paid', priceIdr: 29000, active: true, duration: { unit: 'month', value: 1 } },
    { key: 'm3', kind: 'paid', priceIdr: 79000, active: true, duration: { unit: 'month', value: 3 } },
    { key: 'm12', kind: 'paid', priceIdr: 249000, active: true, duration: { unit: 'month', value: 12 } },
    { key: 'trial', kind: 'approval', priceIdr: 0, active: false, duration: { unit: 'day', value: 14 }, approval: DEFAULT_APPROVAL },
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
  const mergeOne = (raw: Record<string, unknown> | undefined, def: SalePlan): SalePlan => {
    if (def.kind === 'paid') {
      // Durasi paket berbayar tetap (1/3/12 bulan); baris lama `{ months }` ikut kompatibel.
      return { key: def.key, kind: 'paid', active: bool(raw?.active, def.active), priceIdr: Math.round(num(raw?.priceIdr, def.priceIdr)), duration: def.duration }
    }
    const rd = isObj(raw?.duration) ? raw!.duration as Record<string, unknown> : {}
    const ra = isObj(raw?.approval) ? raw!.approval as Record<string, unknown> : {}
    const rf = isObj(ra.feedback) ? ra.feedback : {}
    const rn = isObj(ra.notify) ? ra.notify : {}
    const da = def.approval ?? DEFAULT_APPROVAL
    return {
      key: def.key, kind: 'approval', active: bool(raw?.active, def.active), priceIdr: 0,
      duration: { unit: 'day', value: Math.round(num(rd.value, def.duration.value)) },
      approval: {
        cooldownDays: Math.round(num(ra.cooldownDays, da.cooldownDays)),
        oncePerUser: bool(ra.oncePerUser, da.oncePerUser),
        feedback: { enabled: bool(rf.enabled, da.feedback.enabled), day: Math.round(num(rf.day, da.feedback.day)), beforeEnd: Math.round(num(rf.beforeEnd, da.feedback.beforeEnd)) },
        notify: { push: bool(rn.push, da.notify.push), email: bool(rn.email, da.notify.email) },
      },
    }
  }
  const plans: SalePlan[] = d.plans.map(def => mergeOne(rawPlans.find(x => x.key === def.key), def))
  // Paket persetujuan tambahan (key bebas) ikut disimpan.
  for (const x of rawPlans) {
    if (typeof x.key !== 'string' || !PLAN_KEY_RE.test(x.key) || plans.some(p => p.key === x.key) || x.kind !== 'approval') continue
    plans.push(mergeOne(x, { key: x.key, kind: 'approval', active: false, priceIdr: 0, duration: { unit: 'day', value: 14 }, approval: DEFAULT_APPROVAL }))
  }
  const pf = isObj(r.platforms) ? r.platforms : {}
  const pay = isObj(r.payment) ? r.payment : {}
  const provider: PaymentProvider = pay.provider === 'placeholder' || pay.provider === 'url_template' ? pay.provider : 'none'
  return {
    mode: r.mode === 'tester' || r.mode === 'open' ? r.mode : 'soon',
    testers: strList(r.testers, d.testers),
    platforms: { android: bool(pf.android, d.platforms.android), ios: bool(pf.ios, d.platforms.ios) },
    copy: { id: lang('id'), en: lang('en') },
    plans,
    defaultPlan: typeof r.defaultPlan === 'string' && plans.some(x => x.key === r.defaultPlan) ? r.defaultPlan : d.defaultPlan,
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
    if (p.kind === 'approval') {
      if (!Number.isInteger(p.duration.value) || p.duration.value < 1 || p.duration.value > 365) return `Durasi paket ${p.key} harus 1–365 hari`
      const a = p.approval
      if (!a) return `Pengaturan persetujuan paket ${p.key} hilang`
      if (!Number.isInteger(a.cooldownDays) || a.cooldownDays < 0 || a.cooldownDays > 365) return 'Jeda minta lagi harus 0–365 hari'
      if (!Number.isInteger(a.feedback.day) || a.feedback.day < 1 || a.feedback.day > 365) return 'Hari feedback tengah harus 1–365'
      if (!Number.isInteger(a.feedback.beforeEnd) || a.feedback.beforeEnd < 1 || a.feedback.beforeEnd > 365) return 'Hari feedback sebelum berakhir harus 1–365'
    } else if (!Number.isInteger(p.priceIdr) || p.priceIdr < 1000) return `Harga paket ${p.duration.value} bulan harus bilangan bulat ≥ Rp1.000`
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

export type PlanView = {
  key: PlanKey; kind: PlanKind
  /** Paket berbayar: jumlah bulan. Paket persetujuan: 0 (pakai durationDays). */
  months: number
  durationDays: number | null
  priceIdr: number; perMonthIdr: number; savePct: number
}

export const activePlans = (s: PremiumSaleConfig) => s.plans.filter(p => p.active)
export const hasPaidActive = (s: PremiumSaleConfig) => activePlans(s).some(p => p.kind === 'paid')
/** Ada paket persetujuan aktif dan tidak ada paket berbayar aktif (fase Trial saja). */
export const approvalOnly = (s: PremiumSaleConfig) => activePlans(s).some(p => p.kind === 'approval') && !hasPaidActive(s)

export type Catalog = 'none' | 'paid' | 'trialOnly' | 'both'
/** Isi katalog yang dilihat user. `allowed` = hasil canBuy (mode + platform + tester): mode Segera hadir menang atas paket aktif. */
export function catalogOf(s: PremiumSaleConfig, allowed: boolean): Catalog {
  if (!allowed) return 'none'
  const paid = hasPaidActive(s), appr = activePlans(s).some(p => p.kind === 'approval')
  return paid && appr ? 'both' : paid ? 'paid' : appr ? 'trialOnly' : 'none'
}

/** Paket aktif untuk app. savePct = round((1 − harga / (harga 1 bulan × bulan)) × 100), 0 bila tidak hemat. */
export function planViews(s: PremiumSaleConfig): PlanView[] {
  const base = s.plans.find(p => p.key === 'm1' && p.kind === 'paid')?.priceIdr ?? 0
  return activePlans(s).map(p => {
    if (p.kind === 'approval') return { key: p.key, kind: p.kind, months: 0, durationDays: p.duration.value, priceIdr: 0, perMonthIdr: 0, savePct: 0 }
    const months = p.duration.value
    const pct = base > 0 && months > 1 ? Math.round((1 - p.priceIdr / (base * months)) * 100) : 0
    return { key: p.key, kind: p.kind, months, durationDays: null, priceIdr: p.priceIdr, perMonthIdr: Math.round(p.priceIdr / months), savePct: Math.max(0, pct) }
  })
}

/** Harga per bulan termurah dari paket BERBAYAR aktif ("mulai Rp20.750/bulan"), atau null. */
export function fromPriceIdr(s: PremiumSaleConfig): number | null {
  const v = planViews(s).filter(p => p.kind === 'paid')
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

/** Tambah `n` hari lalu akhiri di 23.59.59 WIB hari itu (masa aktif paket hari berakhir di ujung hari). */
export function addDaysEndOfDay(from: Date, n: number): Date {
  const w = new Date(from.getTime() + WIB + n * 86_400_000)
  return new Date(Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate(), 23, 59, 59, 999) - WIB)
}

/** Masa aktif untuk durasi apa pun (bulan kalender atau hari). Perpanjangan menyambung dari tanggal berakhir bila masih Premium. */
export function premiumPeriodFor(now: Date, currentUntil: Date | null, duration: PlanDuration): { start: Date; end: Date } {
  const start = currentUntil && currentUntil.getTime() > now.getTime() ? currentUntil : now
  return { start, end: duration.unit === 'month' ? addCalendarMonths(start, duration.value) : addDaysEndOfDay(start, duration.value) }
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

/** App mobile ≥ 1.4.0 mengenal paket persetujuan (`kind`). App lama tidak dikirimi paket approval supaya tidak mencoba checkout Rp0. */
export const APPROVAL_MIN_APP = [1, 4, 0] as const
export function appSupportsApproval(version: string | null | undefined): boolean {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(version ?? '')
  if (!m) return false
  const v = [Number(m[1]), Number(m[2]), Number(m[3])]
  for (let i = 0; i < 3; i++) if (v[i] !== APPROVAL_MIN_APP[i]) return v[i] > APPROVAL_MIN_APP[i]
  return true
}

/** Katalog yang dilihat app tertentu: paket persetujuan disaring untuk app lama. */
export function saleForApp(s: PremiumSaleConfig, appVersion: string | null | undefined): PremiumSaleConfig {
  return appSupportsApproval(appVersion) ? s : { ...s, plans: s.plans.filter(p => p.kind !== 'approval') }
}
