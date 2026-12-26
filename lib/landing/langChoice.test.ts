import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { GET } from '@/app/api/geo/route'
import { shouldOfferEnglish } from '@/components/landing/v2/langChoice'

const country = async (code?: string) => {
  const req = new NextRequest('http://x/api/geo', code ? { headers: { 'cf-ipcountry': code } } : {})
  return (await GET(req).json()).country
}

describe('tawaran bahasa Inggris', () => {
  it('hanya untuk pengunjung luar Indonesia yang belum memilih', () => {
    expect(shouldOfferEnglish('SG', null)).toBe(true)
    expect(shouldOfferEnglish('ID', null)).toBe(false)
    expect(shouldOfferEnglish(null, null)).toBe(false)
    expect(shouldOfferEnglish('SG', 'id')).toBe(false)
  })
  it('membaca negara dari header Cloudflare', async () => {
    expect(await country('sg')).toBe('SG')
    expect(await country('XX')).toBeNull()
    expect(await country('T1')).toBeNull()
    expect(await country()).toBeNull()
  })
})
