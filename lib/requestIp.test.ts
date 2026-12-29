import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { clientIp } from '@/lib/requestIp'

const ip = (headers: Record<string, string>) => clientIp(new NextRequest('http://x/', { headers }))

describe('clientIp', () => {
  it('memakai CF-Connecting-IP kalau request datang dari Cloudflare', () => {
    expect(ip({ 'x-real-ip': '172.70.1.9', 'cf-connecting-ip': '36.68.1.2' })).toBe('36.68.1.2')
    expect(ip({ 'x-real-ip': '2606:4700::1', 'cf-connecting-ip': '2001:448a::5' })).toBe('2001:448a::5')
    expect(ip({ 'x-real-ip': '::ffff:104.16.0.1', 'cf-connecting-ip': '36.68.1.2' })).toBe('36.68.1.2')
    expect(ip({ 'x-forwarded-for': '1.1.1.1, 162.158.3.4', 'cf-connecting-ip': '36.68.1.2' })).toBe('36.68.1.2')
  })
  it('mengabaikan header itu dari alamat lain atau kalau isinya bukan IP', () => {
    expect(ip({ 'x-real-ip': '36.68.9.9', 'cf-connecting-ip': '8.8.8.8' })).toBe('36.68.9.9')
    expect(ip({ 'x-real-ip': '172.70.1.9', 'cf-connecting-ip': 'bukan-ip' })).toBe('172.70.1.9')
    expect(ip({ 'x-real-ip': '172.70.1.9' })).toBe('172.70.1.9')
    expect(ip({ 'cf-connecting-ip': '8.8.8.8' })).toBe('unknown')
  })
})
