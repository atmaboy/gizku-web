import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { pushTokens, users } from '@/drizzle/schema'
import type { EmailLang } from '@/lib/emailTemplates/layout'

const asLang = (v: string | null | undefined): EmailLang | undefined => (v === 'en' || v === 'id' ? v : undefined)

/** Bahasa dari permintaan: header app (`x-app-language`), lalu cookie bahasa halaman web. */
export function requestLang(req: Request): EmailLang | undefined {
  return asLang(req.headers.get('x-app-language'))
    ?? asLang(req.headers.get('cookie')?.match(/(?:^|;\s*)gizku_language=(id|en)\b/)?.[1])
}

/** Bahasa email untuk satu akun: dari permintaan, lalu bahasa app di perangkatnya, lalu Indonesia. */
export async function resolveEmailLang(userId: string | null, fromRequest?: EmailLang): Promise<EmailLang> {
  if (fromRequest) return fromRequest
  if (!userId) return 'id'
  try {
    const [row] = await db.select({ language: pushTokens.language }).from(pushTokens).where(eq(pushTokens.userId, userId)).limit(1)
    return asLang(row?.language) ?? 'id'
  } catch {
    return 'id'
  }
}

export async function resolveEmailLangByAddress(email: string): Promise<EmailLang> {
  try {
    const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email.trim().toLowerCase())).limit(1)
    return resolveEmailLang(user?.id ?? null)
  } catch {
    return 'id'
  }
}
