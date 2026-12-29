import { verifyPassword } from '@/lib/password.mjs'
import { createKeyedLimit } from '@/lib/rateLimiter'

const failures = createKeyedLimit({ max: 10, windowMs: 15 * 60 * 1000 })

/** Cek password akun yang sedang login, dengan batas percobaan gagal per akun. */
export async function checkOwnPassword(userId: string, password: string, stored: string | null): Promise<'ok' | 'wrong' | 'too_many'> {
  if (!failures(userId)) return 'too_many'
  if (!(await verifyPassword(password, stored))) return 'wrong'
  failures.release(userId)
  return 'ok'
}
