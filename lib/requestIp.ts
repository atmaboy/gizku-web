import { BlockList, isIP } from 'node:net'
import type { NextRequest } from 'next/server'

/** https://www.cloudflare.com/ips (diambil 29 Des 2026). Perbarui kalau Cloudflare mengubah daftarnya. */
const CLOUDFLARE_RANGES = [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18',
  '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17',
  '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32',
  '2a06:98c0::/29', '2c0f:f248::/32',
]

const cloudflare = new BlockList()
for (const range of CLOUDFLARE_RANGES) {
  const [net, bits] = range.split('/')
  cloudflare.addSubnet(net, Number(bits), isIP(net) === 6 ? 'ipv6' : 'ipv4')
}

function fromCloudflare(ip: string) {
  const plain = ip.replace(/^::ffff:(?=\d+\.)/i, '')
  const family = isIP(plain)
  return family !== 0 && cloudflare.check(plain, family === 6 ? 'ipv6' : 'ipv4')
}

/**
 * Di belakang proxy Coolify: X-Real-Ip, atau hop terakhir X-Forwarded-For (yang ditambahkan proxy).
 * Kalau alamat itu milik Cloudflare, IP pengunjung ada di CF-Connecting-IP. Dari alamat lain
 * header tersebut diabaikan, karena bisa diisi sembarang oleh pengirim.
 */
export function clientIp(req: NextRequest) {
  const peer = req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',').pop()?.trim() ?? 'unknown'
  const visitor = req.headers.get('cf-connecting-ip')?.trim()
  return visitor && isIP(visitor) && fromCloudflare(peer) ? visitor : peer
}
