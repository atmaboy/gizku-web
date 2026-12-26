/**
 * Kode negara pengunjung dari header `CF-IPCountry` milik Cloudflare.
 * `null` kalau request tidak lewat proxy Cloudflare. IP tidak dibaca atau disimpan.
 */
import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export function GET(req: NextRequest) {
  const code = req.headers.get('cf-ipcountry')?.toUpperCase() ?? ''
  // XX = tidak diketahui, T1 = jaringan Tor.
  const country = /^[A-Z]{2}$/.test(code) && code !== 'XX' ? code : null
  return NextResponse.json({ country }, { headers: { 'Cache-Control': 'no-store' } })
}
