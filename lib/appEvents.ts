import { db } from '@/lib/db'
import { reviewPromptLog } from '@/drizzle/schema'
import type { AppClient } from '@/lib/appClient'

/**
 * Event in-app review dari app mobile (POST /api/app-events). Tabel: review_prompt_log (sql/026).
 * Body dikontrol klien: semua field divalidasi ketat dan yang tidak dikenal dibuang.
 */
export const REVIEW_EVENTS = ['requested', 'completed', 'error', 'skipped'] as const
export const REVIEW_SKIP_REASONS = ['few_saved', 'too_soon', 'max_attempts', 'cooldown'] as const

export type ReviewEvent = (typeof REVIEW_EVENTS)[number]
export type ReviewPromptEvent = {
  event: ReviewEvent
  attempt: number | null
  durationMs: number | null
  likelyShown: boolean | null
  skipReason: (typeof REVIEW_SKIP_REASONS)[number] | null
}

const MAX_INT = 2_147_483_647

function intOrNull(v: unknown, max: number): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : null
}

/** Kembalikan event yang sudah bersih, atau null bila body bukan event review yang valid. */
export function parseReviewPromptEvent(body: unknown): ReviewPromptEvent | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  if (b.type !== 'review_prompt') return null
  if (typeof b.event !== 'string' || !(REVIEW_EVENTS as readonly string[]).includes(b.event)) return null
  const skipReason = typeof b.skipReason === 'string' && (REVIEW_SKIP_REASONS as readonly string[]).includes(b.skipReason)
    ? (b.skipReason as ReviewPromptEvent['skipReason'])
    : null
  return {
    event: b.event as ReviewEvent,
    attempt: intOrNull(b.attempt, 100),
    durationMs: intOrNull(b.durationMs, MAX_INT),
    likelyShown: typeof b.likelyShown === 'boolean' ? b.likelyShown : null,
    skipReason: b.event === 'skipped' ? skipReason : null,
  }
}

/**
 * Simpan satu event. Tidak pernah melempar error: log tambahan tidak boleh menggagalkan request
 * (mis. migrasi 026 belum dijalankan).
 */
export async function recordReviewPromptEvent(userId: string, client: AppClient | null, e: ReviewPromptEvent): Promise<void> {
  try {
    await db.insert(reviewPromptLog).values({
      userId,
      deviceId: client?.deviceId ?? null,
      platform: client?.platform ?? null,
      appVersion: client?.version ?? null,
      event: e.event,
      attempt: e.attempt,
      durationMs: e.durationMs,
      likelyShown: e.likelyShown,
      skipReason: e.skipReason,
    })
  } catch (err) {
    console.error('[appEvents] review_prompt_log', err)
  }
}
