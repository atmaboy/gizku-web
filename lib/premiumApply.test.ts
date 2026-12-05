import { describe, expect, it } from 'vitest'
import { decideApply } from '@/lib/premiumApply'

const now = new Date('2026-11-13T03:24:00.000Z')
const order = (status: 'pending' | 'paid' | 'failed' | 'expired' | 'cancelled' = 'pending', months = 12) => ({ status, totalIdr: 249000, months })

describe('decideApply · paid', () => {
  it('pending + nominal cocok → aktif dari sekarang (gratis) selama bulan kalender', () => {
    const d = decideApply(order(), { status: 'paid', amountIdr: 249000 }, null, now)
    expect(d.kind).toBe('paid')
    if (d.kind === 'paid') {
      expect(d.periodStart).toEqual(now)
      expect(d.periodEnd).toEqual(new Date('2027-11-13T03:24:00.000Z'))
      expect(d.late).toBe(false)
    }
  })
  it('nominal tidak cocok → ditolak (P2)', () => {
    expect(decideApply(order(), { status: 'paid', amountIdr: 1000 }, null, now)).toEqual({ kind: 'reject', reason: 'amount_mismatch' })
    expect(decideApply(order(), { status: 'paid' }, null, now)).toEqual({ kind: 'reject', reason: 'amount_mismatch' })
  })
  it('idempoten: sudah paid → noop, tidak memperpanjang lagi', () => {
    expect(decideApply(order('paid'), { status: 'paid', amountIdr: 249000 }, new Date('2027-11-13T03:24:00.000Z'), now)).toEqual({ kind: 'noop', reason: 'already_paid' })
  })
  it('masih Premium: lanjut dari tanggal berakhir yang sekarang', () => {
    const until = new Date('2027-01-05T00:00:00.000Z')
    const d = decideApply(order('pending', 1), { status: 'paid', amountIdr: 249000 }, until, now)
    expect(d.kind === 'paid' && d.periodStart).toEqual(until)
    expect(d.kind === 'paid' && d.periodEnd).toEqual(new Date('2027-02-05T00:00:00.000Z'))
  })
  it('Premium yang sudah berakhir: mulai dari sekarang', () => {
    const d = decideApply(order(), { status: 'paid', amountIdr: 249000 }, new Date('2026-10-01T00:00:00.000Z'), now)
    expect(d.kind === 'paid' && d.periodStart).toEqual(now)
  })
  it('sukses untuk pesanan expired/failed/cancelled tetap diaktifkan dan ditandai late', () => {
    for (const st of ['expired', 'failed', 'cancelled'] as const) {
      const d = decideApply(order(st), { status: 'paid', amountIdr: 249000 }, null, now)
      expect(d.kind === 'paid' && d.late).toBe(true)
    }
  })
})

describe('decideApply · gagal/kedaluwarsa/batal', () => {
  it('pending → status baru dengan alasan default', () => {
    expect(decideApply(order(), { status: 'failed' }, null, now)).toEqual({ kind: 'status', status: 'failed', failureReason: 'declined' })
    expect(decideApply(order(), { status: 'expired' }, null, now)).toEqual({ kind: 'status', status: 'expired', failureReason: 'expired' })
    expect(decideApply(order(), { status: 'cancelled' }, null, now)).toEqual({ kind: 'status', status: 'cancelled', failureReason: 'cancelled_by_user' })
  })
  it('status paid tidak bisa turun; failed tidak jadi expired (urutan terbalik)', () => {
    expect(decideApply(order('paid'), { status: 'failed' }, null, now)).toEqual({ kind: 'noop', reason: 'not_pending' })
    expect(decideApply(order('paid'), { status: 'expired' }, null, now)).toEqual({ kind: 'noop', reason: 'not_pending' })
    expect(decideApply(order('failed'), { status: 'expired' }, null, now)).toEqual({ kind: 'noop', reason: 'not_pending' })
  })
})
