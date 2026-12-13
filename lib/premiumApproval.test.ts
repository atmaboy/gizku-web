import { describe, expect, it } from 'vitest'
import { canRequest, dayOfPeriod, decideApprove, feedbackStage } from '@/lib/premiumApproval'
import {
  DEFAULT_APPROVAL, DEFAULT_PREMIUM_SALE, addDaysEndOfDay, appSupportsApproval, approvalOnly, catalogOf, mergePremiumSale,
  planViews, premiumPeriodFor, saleForApp, validatePremiumSale,
} from '@/lib/premiumSale'

const D = 86_400_000
const now = new Date('2026-12-13T05:00:00Z') // 12.00 WIB
const plan = { active: true, approval: DEFAULT_APPROVAL }

describe('premiumPeriodFor', () => {
  it('paket hari berakhir 23.59 WIB, perpanjangan menyambung', () => {
    const p = premiumPeriodFor(now, null, { unit: 'day', value: 14 })
    expect(p.start).toEqual(now)
    expect(p.end.toISOString()).toBe('2026-12-27T16:59:59.999Z')
    const until = new Date('2026-12-20T00:00:00Z')
    expect(premiumPeriodFor(now, until, { unit: 'day', value: 1 }).start).toEqual(until)
  })
  it('paket bulan tetap bulan kalender', () => {
    expect(premiumPeriodFor(now, null, { unit: 'month', value: 1 }).end.toISOString()).toBe('2027-01-13T05:00:00.000Z')
  })
  it('addDaysEndOfDay', () => {
    expect(addDaysEndOfDay(new Date('2026-12-13T18:00:00Z'), 0).toISOString()).toBe('2026-12-14T16:59:59.999Z') // 01.00 WIB 14 Des
  })
})

describe('canRequest', () => {
  it('ok, pending, used, cooldown, inactive', () => {
    expect(canRequest(plan, [], now).state).toBe('ok')
    expect(canRequest(plan, [{ status: 'requested', decidedAt: null, createdAt: now }], now).state).toBe('pending')
    expect(canRequest(plan, [{ status: 'paid', decidedAt: now, createdAt: now }], now).state).toBe('used')
    const declined = canRequest(plan, [{ status: 'declined', decidedAt: new Date(now.getTime() - 5 * D), createdAt: now }], now)
    expect(declined.state).toBe('cooldown')
    expect(declined.retryAfter?.getTime()).toBe(now.getTime() + 25 * D)
    expect(canRequest(plan, [{ status: 'declined', decidedAt: new Date(now.getTime() - 31 * D), createdAt: now }], now).state).toBe('ok')
    expect(canRequest({ ...plan, active: false }, [], now).state).toBe('inactive')
    expect(canRequest({ active: true, approval: { ...DEFAULT_APPROVAL, oncePerUser: false } }, [{ status: 'paid', decidedAt: now, createdAt: now }], now).state).toBe('ok')
  })
})

describe('decideApprove', () => {
  it('requested/declined → paid; status lain noop; Premium berbayar ditolak', () => {
    const d = decideApprove({ status: 'requested' }, 14, null, false, now)
    expect(d.kind).toBe('paid')
    expect(decideApprove({ status: 'declined' }, 7, null, false, now).kind).toBe('paid')
    expect(decideApprove({ status: 'paid' }, 14, null, false, now)).toEqual({ kind: 'noop', reason: 'not_requested' })
    expect(decideApprove({ status: 'requested' }, 14, null, true, now)).toEqual({ kind: 'reject', reason: 'already_premium' })
    expect(decideApprove({ status: 'requested' }, 0, null, false, now)).toEqual({ kind: 'reject', reason: 'bad_days' })
    expect(decideApprove({ status: 'requested' }, 366, null, false, now).kind).toBe('reject')
  })
  it('Premium manual yang masih aktif: masa baru menyambung', () => {
    const until = new Date(now.getTime() + 3 * D)
    const d = decideApprove({ status: 'requested' }, 14, until, false, now)
    expect(d.kind === 'paid' && d.periodStart).toEqual(until)
  })
})

describe('feedbackStage', () => {
  const start = now
  const end = new Date(now.getTime() + 14 * D)
  const o = { periodStart: start, periodEnd: end, feedbackMidAt: null, feedbackEndAt: null }
  const fb = DEFAULT_APPROVAL.feedback
  it('mid hari ke-3, end 2 hari sebelum berakhir, sekali saja', () => {
    expect(feedbackStage(o, fb, new Date(start.getTime() + 2 * D))).toBeNull()
    expect(feedbackStage(o, fb, new Date(start.getTime() + 3 * D))).toBe('mid')
    expect(feedbackStage({ ...o, feedbackMidAt: now }, fb, new Date(start.getTime() + 5 * D))).toBeNull()
    expect(feedbackStage({ ...o, feedbackMidAt: now }, fb, new Date(start.getTime() + 12 * D))).toBe('end')
    expect(feedbackStage({ ...o, feedbackMidAt: now, feedbackEndAt: now }, fb, new Date(start.getTime() + 13 * D))).toBeNull()
  })
  it('dua tahap jatuh tempo → end saja; durasi pendek hanya end', () => {
    expect(feedbackStage(o, fb, new Date(start.getTime() + 12 * D))).toBe('end')
    const short = { ...o, periodEnd: new Date(start.getTime() + 4 * D) }
    expect(feedbackStage(short, fb, new Date(start.getTime() + 2 * D))).toBe('end')
  })
  it('nonaktif atau sudah berakhir → null', () => {
    expect(feedbackStage(o, { ...fb, enabled: false }, new Date(start.getTime() + 3 * D))).toBeNull()
    expect(feedbackStage(o, fb, new Date(end.getTime() + 1))).toBeNull()
  })
  it('dayOfPeriod', () => {
    expect(dayOfPeriod(start, end, new Date(start.getTime() + 2.5 * D))).toEqual({ dayOf: 3, days: 14, daysLeft: 12 })
  })
})

describe('katalog generik', () => {
  const trialOnly = mergePremiumSale({
    mode: 'open', platforms: { android: true },
    plans: [{ key: 'm1', active: false }, { key: 'm3', active: false }, { key: 'm12', active: false }, { key: 'trial', active: true }],
    defaultPlan: 'trial',
  })
  it('baris lama { key, months } tetap terbaca sebagai paid; trial ditambah dari default', () => {
    const s = mergePremiumSale({ plans: [{ key: 'm1', months: 1, priceIdr: 30000, active: true }] })
    expect(s.plans.find(p => p.key === 'm1')).toMatchObject({ kind: 'paid', priceIdr: 30000, duration: { unit: 'month', value: 1 } })
    expect(s.plans.find(p => p.key === 'trial')).toMatchObject({ kind: 'approval', active: false, priceIdr: 0, duration: { unit: 'day', value: 14 } })
  })
  it('harga paket persetujuan dipaksa 0; paket persetujuan tambahan ikut', () => {
    const s = mergePremiumSale({ plans: [{ key: 'trial', priceIdr: 5000, active: true }, { key: 'kreator', kind: 'approval', active: true, duration: { value: 30 } }] })
    expect(s.plans.find(p => p.key === 'trial')!.priceIdr).toBe(0)
    expect(s.plans.find(p => p.key === 'kreator')).toMatchObject({ kind: 'approval', duration: { unit: 'day', value: 30 } })
  })
  it('catalog, approvalOnly, planViews', () => {
    expect(catalogOf(trialOnly, true)).toBe('trialOnly')
    expect(catalogOf(trialOnly, false)).toBe('none')
    expect(approvalOnly(trialOnly)).toBe(true)
    expect(catalogOf(DEFAULT_PREMIUM_SALE, true)).toBe('paid')
    const both = mergePremiumSale({ plans: [{ key: 'trial', active: true }] })
    expect(catalogOf(both, true)).toBe('both')
    expect(planViews(trialOnly)).toEqual([{ key: 'trial', kind: 'approval', months: 0, durationDays: 14, priceIdr: 0, perMonthIdr: 0, savePct: 0 }])
  })
  it('validasi durasi hari dan defaultPlan', () => {
    expect(validatePremiumSale(trialOnly)).toBeNull()
    const bad = structuredClone(trialOnly); bad.plans.find(p => p.key === 'trial')!.duration.value = 400
    expect(validatePremiumSale(bad)).toMatch(/1–365/)
  })
  it('app lama tidak melihat paket persetujuan', () => {
    expect(appSupportsApproval('1.3.0')).toBe(false)
    expect(appSupportsApproval('1.4.0')).toBe(true)
    expect(appSupportsApproval('2.0.1')).toBe(true)
    expect(appSupportsApproval(null)).toBe(false)
    expect(catalogOf(saleForApp(trialOnly, '1.3.2'), true)).toBe('none')
  })
})
