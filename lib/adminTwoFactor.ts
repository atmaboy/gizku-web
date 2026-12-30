/**
 * Verifikasi 2 langkah admin: kode 6 digit lewat Telegram, dengan kode cadangan sekali pakai.
 * Saklar darurat: env ADMIN_2FA_DISABLED=true. Kode yang sedang berjalan disimpan di memori proses.
 */
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { adminConfig } from '@/drizzle/schema'
import { getCfg, setCfg } from '@/lib/admin'
import { createKeyedLimit } from '@/lib/rateLimiter'

const ENABLED_KEY = 'admin_2fa_enabled'
const BACKUP_KEY = 'admin_2fa_backup'
const CODE_TTL_MS = 5 * 60 * 1000
const MAX_ATTEMPTS = 5
const BACKUP_COUNT = 8

export type Purpose = 'login' | 'enable'
type Challenge = { purpose: Purpose; codeHash: string | null; expires: number; attempts: number }

const challenges = new Map<string, Challenge>()
const sends = createKeyedLimit({ max: 5, windowMs: 15 * 60 * 1000 })
const wrongCodes = createKeyedLimit({ max: 20, windowMs: 60 * 60 * 1000 })

const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const normalizeBackup = (s: string) => s.toLowerCase().replace(/[^0-9a-f]/g, '')

export const telegramReady = () => !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.ADMIN_TELEGRAM_CHAT_ID
export const bypassedByEnv = () => process.env.ADMIN_2FA_DISABLED === 'true'
export const isTwoFactorEnabled = async () => (await getCfg(ENABLED_KEY)) === 'true'
export const isTwoFactorRequired = async () => !bypassedByEnv() && isTwoFactorEnabled()

async function sendCode(code: string, ip: string): Promise<boolean> {
  if (!telegramReady()) return false
  const env = process.env.NEXT_PUBLIC_APP_ENV ?? 'local'
  try {
    const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: process.env.ADMIN_TELEGRAM_CHAT_ID,
        text: `Kode backoffice Gizku (${env}): ${code}\nBerlaku 5 menit. Diminta dari IP ${ip}.\nBukan Anda? Segera ganti password admin.`,
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) console.error('[admin] Telegram menolak kode 2 langkah', res.status)
    return res.ok
  } catch {
    console.error('[admin] gagal mengirim kode 2 langkah')
    return false
  }
}

/** `sent: false` tetap membuat challenge, supaya kode cadangan bisa dipakai saat Telegram bermasalah. */
export async function createChallenge(purpose: Purpose, ip: string) {
  const now = Date.now()
  challenges.forEach((c, id) => { if (c.expires <= now) challenges.delete(id) })
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const sent = sends('all') ? await sendCode(code, ip) : false
  const id = randomUUID()
  challenges.set(id, { purpose, codeHash: sent ? hash(`${id}:${code}`) : null, expires: now + CODE_TTL_MS, attempts: 0 })
  return { challengeId: id, sent }
}

/** Hapus satu kode cadangan. Update bersyarat: dua request bersamaan tidak bisa memakai kode yang sama. */
async function consumeBackupCode(input: string) {
  const code = normalizeBackup(input)
  if (code.length !== 10) return false
  const stored = await getCfg(BACKUP_KEY)
  if (!stored) return false
  const list: string[] = JSON.parse(stored)
  const rest = list.filter(h => h !== hash(code))
  if (rest.length === list.length) return false
  const updated = await db.update(adminConfig).set({ value: JSON.stringify(rest), updatedAt: new Date() })
    .where(and(eq(adminConfig.key, BACKUP_KEY), eq(adminConfig.value, stored))).returning()
  return updated.length === 1
}

export async function verifyChallenge(id: unknown, input: unknown, purpose: Purpose): Promise<'ok' | 'wrong' | 'expired' | 'limited'> {
  if (typeof id !== 'string' || typeof input !== 'string') return 'wrong'
  const challenge = challenges.get(id)
  if (!challenge || challenge.purpose !== purpose || challenge.expires <= Date.now()) return 'expired'
  if (!wrongCodes('all')) return 'limited'
  // Dihitung sebelum await, supaya tebakan bersamaan tidak melewati batas.
  if (++challenge.attempts >= MAX_ATTEMPTS) challenges.delete(id)
  const code = input.trim()
  const ok = challenge.codeHash === hash(`${id}:${code}`) || (purpose === 'login' && await consumeBackupCode(code))
  if (!ok) return 'wrong'
  wrongCodes.release('all')
  challenges.delete(id)
  return 'ok'
}

/** Aktifkan dan buat kode cadangan baru. Kode hanya dikembalikan sekali; yang disimpan hash-nya. */
export async function enableTwoFactor() {
  const codes = Array.from({ length: BACKUP_COUNT }, () => randomBytes(5).toString('hex'))
  await setCfg(BACKUP_KEY, JSON.stringify(codes.map(hash)))
  await setCfg(ENABLED_KEY, 'true')
  return codes.map(c => `${c.slice(0, 5)}-${c.slice(5)}`)
}

export async function disableTwoFactor() {
  await setCfg(ENABLED_KEY, 'false')
  await setCfg(BACKUP_KEY, '[]')
  challenges.clear()
}

export const clearChallenges = () => challenges.clear()

export async function twoFactorStatus() {
  const stored = await getCfg(BACKUP_KEY)
  return {
    enabled: await isTwoFactorEnabled(),
    bypassedByEnv: bypassedByEnv(),
    telegramReady: telegramReady(),
    backupRemaining: stored ? (JSON.parse(stored) as string[]).length : 0,
  }
}
