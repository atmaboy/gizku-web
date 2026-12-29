import type { NextRequest } from 'next/server'

/** Di belakang proxy Coolify: X-Real-Ip, atau hop terakhir X-Forwarded-For (yang ditambahkan proxy). */
export function clientIp(req: NextRequest) {
  return req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',').pop()?.trim() ?? 'unknown'
}
