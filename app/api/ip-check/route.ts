/** SEMENTARA (hanya untuk cek staging, hapus setelahnya). Tidak menampilkan alamat IP. */
import { NextRequest, NextResponse } from 'next/server'
import { clientIp } from '@/lib/requestIp'

export const dynamic = 'force-dynamic'

export function GET(req: NextRequest) {
  const asli = req.headers.get('cf-connecting-ip')
  const terbaca = clientIp(req)
  return NextResponse.json({
    lewatCloudflare: !!asli,
    sama: !!asli && terbaca === asli,
    sumber: req.headers.get('x-real-ip') ? 'x-real-ip' : req.headers.get('x-forwarded-for') ? 'x-forwarded-for' : 'tidak ada',
    jaringanInternal: /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|f[cd]|::1)/i.test(terbaca),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
