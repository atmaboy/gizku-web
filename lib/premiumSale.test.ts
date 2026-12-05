import { describe, expect, it } from 'vitest'
import {
  addCalendarMonths, canBuy, DEFAULT_PREMIUM_SALE, fromPriceIdr, mergePremiumSale, paymentReadiness, planViews, premiumPeriod, validatePremiumSale,
} from '@/lib/premiumSale'
import { mergeGoalsConfig, DEFAULT_GOALS_CONFIG } from '@/lib/goalsConfig'

const sale = (over: Record<string, unknown> = {}) => mergePremiumSale({ ...DEFAULT_PREMIUM_SALE, ...over })
const wib = (iso: string) => new Date(`${iso}+07:00`)

describe('addCalendarMonths (bulan kalender, Asia/Jakarta)', () => {
  it('13 Nov + 1 bulan = 13 Des, jam tetap', () => {
    expect(addCalendarMonths(wib('2026-11-13T10:24:00'), 1)).toEqual(wib('2026-12-13T10:24:00'))
  })
  it('31 Jan + 1 bulan = 28 Feb (tahun biasa) dan 29 Feb (kabisat)', () => {
    expect(addCalendarMonths(wib('2027-01-31T08:00:00'), 1)).toEqual(wib('2027-02-28T08:00:00'))
    expect(addCalendarMonths(wib('2028-01-31T08:00:00'), 1)).toEqual(wib('2028-02-29T08:00:00'))
  })
  it('12 bulan dan melewati tahun; 3 bulan', () => {
    expect(addCalendarMonths(wib('2026-11-13T10:24:00'), 12)).toEqual(wib('2027-11-13T10:24:00'))
    expect(addCalendarMonths(wib('2026-11-30T10:00:00'), 3)).toEqual(wib('2027-02-28T10:00:00'))
  })
  it('batas hari mengikuti WIB, bukan UTC (00.30 WIB tanggal 31 = 17.30 UTC tanggal 30)', () => {
    expect(addCalendarMonths(wib('2027-01-31T00:30:00'), 1)).toEqual(wib('2027-02-28T00:30:00'))
  })
})

describe('premiumPeriod', () => {
  const now = wib('2026-11-13T10:00:00')
  it('gratis atau sudah berakhir: mulai dari sekarang', () => {
    expect(premiumPeriod(now, null, 1).start).toEqual(now)
    expect(premiumPeriod(now, wib('2026-11-01T00:00:00'), 1).start).toEqual(now)
  })
  it('masih Premium: lanjut dari tanggal berakhir (tumpuk)', () => {
    const until = wib('2027-01-05T00:00:00')
    const r = premiumPeriod(now, until, 12)
    expect(r.start).toEqual(until)
    expect(r.end).toEqual(wib('2028-01-05T00:00:00'))
  })
})

describe('paymentReadiness', () => {
  const okUrl = 'https://pay.gizku.com/checkout/{orderId}'
  const s = (payment: Record<string, unknown>) => sale({ payment: { ...DEFAULT_PREMIUM_SALE.payment, ...payment } })
  it('default = belum siap (disabled)', () => {
    expect(paymentReadiness(DEFAULT_PREMIUM_SALE, { sandbox: false })).toEqual({ ready: false, reason: 'disabled' })
  })
  it('aktif tanpa provider → no_provider', () => {
    expect(paymentReadiness(s({ enabled: true }), { sandbox: false })).toEqual({ ready: false, reason: 'no_provider' })
  })
  it('placeholder hanya sah saat sandbox; di production = no_provider', () => {
    const c = s({ enabled: true, provider: 'placeholder', checkoutUrlTemplate: okUrl })
    expect(paymentReadiness(c, { sandbox: true })).toEqual({ ready: true })
    expect(paymentReadiness(c, { sandbox: false })).toEqual({ ready: false, reason: 'no_provider' })
  })
  it('URL harus https dan memuat {orderId}', () => {
    expect(paymentReadiness(s({ enabled: true, provider: 'url_template', checkoutUrlTemplate: 'http://x.com/{orderId}' }), { sandbox: false })).toEqual({ ready: false, reason: 'bad_url' })
    expect(paymentReadiness(s({ enabled: true, provider: 'url_template', checkoutUrlTemplate: 'https://x.com/pay' }), { sandbox: false })).toEqual({ ready: false, reason: 'bad_url' })
    expect(paymentReadiness(s({ enabled: true, provider: 'url_template', checkoutUrlTemplate: okUrl }), { sandbox: false })).toEqual({ ready: true })
  })
})

describe('canBuy', () => {
  it('default: tidak ada yang bisa beli', () => {
    expect(canBuy(DEFAULT_PREMIUM_SALE, { email: 'a@b.com', platform: 'android' })).toBe(false)
  })
  it('open: hanya platform yang aktif', () => {
    const c = sale({ mode: 'open', platforms: { android: true, ios: false } })
    expect(canBuy(c, { email: null, platform: 'android' })).toBe(true)
    expect(canBuy(c, { email: null, platform: 'ios' })).toBe(false)
    expect(canBuy(c, { email: null, platform: null })).toBe(false)
    expect(canBuy(c, { email: null, platform: 'web' })).toBe(false)
  })
  it('tester: hanya email terdaftar (tidak peka huruf besar)', () => {
    const c = sale({ mode: 'tester', testers: ['QA@Gizku.com'], platforms: { android: true, ios: false } })
    expect(canBuy(c, { email: 'qa@gizku.com', platform: 'android' })).toBe(true)
    expect(canBuy(c, { email: 'orang@gizku.com', platform: 'android' })).toBe(false)
    expect(canBuy(c, { email: null, platform: 'android' })).toBe(false)
  })
  it('mode tak dikenal = soon', () => {
    expect(mergePremiumSale({ mode: 'nanti-ada' }).mode).toBe('soon')
  })
})

describe('plans & harga', () => {
  it('savePct dari harga 1 bulan; per bulan dibulatkan; 1 bulan tidak hemat', () => {
    const v = planViews(DEFAULT_PREMIUM_SALE)
    expect(v.map(p => [p.key, p.perMonthIdr, p.savePct])).toEqual([['m1', 29000, 0], ['m3', 26333, 9], ['m12', 20750, 28]])
  })
  it('paket nonaktif tidak dikirim; fromPrice = per bulan termurah paket aktif', () => {
    const c = sale({ plans: [{ key: 'm1', priceIdr: 29000, active: true }, { key: 'm3', priceIdr: 79000, active: true }, { key: 'm12', priceIdr: 249000, active: false }] })
    expect(planViews(c).map(p => p.key)).toEqual(['m1', 'm3'])
    expect(fromPriceIdr(c)).toBe(26333)
    expect(fromPriceIdr(sale({ plans: DEFAULT_PREMIUM_SALE.plans.map(p => ({ ...p, active: false })) }))).toBeNull()
  })
})

describe('validatePremiumSale', () => {
  it('default valid', () => expect(validatePremiumSale(DEFAULT_PREMIUM_SALE)).toBeNull())
  it('harga bulat ≥ 1.000', () => {
    expect(validatePremiumSale(sale({ plans: [{ key: 'm1', priceIdr: 500, active: true }, { key: 'm3', priceIdr: 79000, active: true }, { key: 'm12', priceIdr: 249000, active: true }] }))).toMatch(/Harga paket 1 bulan/)
  })
  it('mode ≠ soon butuh minimal satu paket aktif', () => {
    const none = DEFAULT_PREMIUM_SALE.plans.map(p => ({ ...p, active: false }))
    expect(validatePremiumSale(sale({ mode: 'open', plans: none }))).toMatch(/Minimal satu paket/)
    expect(validatePremiumSale(sale({ mode: 'soon', plans: none }))).toBeNull()
  })
  it('URL pembayaran, TTL, kuota, email tester', () => {
    expect(validatePremiumSale(sale({ payment: { ...DEFAULT_PREMIUM_SALE.payment, checkoutUrlTemplate: 'https://x.com/nope' } }))).toMatch(/\{orderId\}/)
    expect(validatePremiumSale(sale({ paymentTtlHours: 0 }))).toMatch(/Batas waktu/)
    expect(validatePremiumSale(sale({ premiumDailyQuota: 0 }))).toMatch(/Kuota/)
    expect(validatePremiumSale(sale({ testers: ['bukan-email'] }))).toMatch(/tester/)
  })
})

describe('goalsConfig lama tetap terbaca', () => {
  it('premiumSale lama { mode: soon, copy } → default untuk field baru', () => {
    const c = mergeGoalsConfig({ premiumSale: { mode: 'soon', copy: { id: { title: 'X', body: 'Y' } } } })
    expect(c.premiumSale.copy.id.title).toBe('X')
    expect(c.premiumSale.plans).toHaveLength(3)
    expect(c.premiumSale.payment.enabled).toBe(false)
    expect(mergeGoalsConfig({})).toEqual(DEFAULT_GOALS_CONFIG)
  })
})
