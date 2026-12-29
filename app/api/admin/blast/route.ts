/**
 * Admin backoffice — Blast Notifikasi (push notification, Telegram, atau Email).
 *
 * GET  ?action=list&page=&per_page=       — riwayat batch, terbaru dulu
 * GET  ?action=detail&id=                 — detail satu batch + provider breakdown + rincian kegagalan
 * GET  ?action=recipients&id=&page=&per_page= — log mentah per-penerima (username/email, status, error, raw response)
 * GET  ?action=estimate&channel=&target_type=&usernames=a,b,c — estimasi penerima saat compose
 * GET  ?action=duplicate_source&id=     — isi + jumlah penerima (semua/berhasil/gagal) batch sumber untuk "Duplikat"
 * GET  ?action=lookup_username&channel=&q= — cari username/telegram handle (untuk chip target spesifik; push/telegram saja)
 * GET  ?action=resolve_username&channel=&value= — cocokkan 1 input admin ke identitas channel (username app / Telegram) secara persis
 * POST ?action=create                     — buat + kirim/jadwalkan batch baru (targetType 'list' + duplicateFrom {id, mode} untuk duplikat)
 * POST ?action=cancel                     — batalkan batch yang masih 'scheduled'
 * POST ?action=check_receipts             — cek status delivery asli (Expo push receipts) untuk 1 batch
 */
import { emailBlocksToText, readEmailBlocks, type EmailBlock } from '@/lib/blastEmailBlocks'
import { readNotificationBlocks, type NotificationBlock } from '@/lib/notificationBlocks'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { users, telegramUsers, notificationBlasts, notificationBlastRecipients } from '@/drizzle/schema'
import { requireAdmin } from '@/lib/admin'
import { ok, err, setCors } from '@/lib/utils'
import { dispatchBlast, estimateRecipients, getProviderBreakdown, searchUsernamesForChannel, resolveUsernameForChannel, checkPushReceipts, getDuplicateAudience, resolveEmailTargets, DUPLICATE_MODES, type DuplicateMode } from '@/lib/blast'
import { eq, and, desc, count, inArray } from 'drizzle-orm'
import { TELEGRAM_MAX_IMAGES, splitTelegramBody } from '@/lib/blastContent'
import { LINK_TYPES, NOTIFICATION_SCREENS, checkWhitelistedUrl, urlCheckError, type LinkType } from '@/lib/notificationLinks'
import { getWhitelistEntries } from '@/lib/linkWhitelist'
import { BANNER_MAX_BYTES, fmtMB, isOwnStorageUrl } from '@/lib/pushImage'

export const runtime = 'nodejs'
export const maxDuration = 60

const MAX_SPECIFIC_TARGETS = 10
const MAX_SPECIFIC_EMAIL_TARGETS = 100
const MAX_BODY_LENGTH = 300
const MAX_PUSH_TITLE_LENGTH = 65
// Telegram text becomes a photo caption when the blast has images (Telegram caps captions at 1024).
const MAX_TELEGRAM_BODY_LENGTH = 1024
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function jsonErr(msg: string, status = 500) {
  const h = new Headers()
  setCors(h)
  return Response.json({ error: msg }, { status, headers: h })
}

/** Ukuran file gambar (byte) lewat HEAD, hanya untuk URL di storage kita. Null kalau tidak diketahui. */
async function imageSizeBytes(url: string): Promise<number | null> {
  if (!isOwnStorageUrl(url)) return null
  try {
    const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(5000) })
    const n = Number(res.headers.get('content-length'))
    return res.ok && Number.isFinite(n) && n > 0 ? n : null
  } catch { return null }
}

function resolveChannel(raw: string | null): 'push' | 'telegram' | 'email' {
  if (raw === 'telegram') return 'telegram'
  if (raw === 'email') return 'email'
  return 'push'
}

export async function OPTIONS() {
  const h = new Headers(); setCors(h)
  return new Response(null, { status: 204, headers: h })
}

export async function GET(req: NextRequest) {
  const authError = await requireAdmin(req)
  if (authError) return authError

  try {
    return await handleGet(req)
  } catch (e) {
    console.error('[admin/blast GET]', e)
    return jsonErr('Gagal memuat data blast notifikasi. Pastikan migration sql/004_create_push_notifications.sql dan sql/016_email_blast.sql sudah dijalankan di database ini.')
  }
}

async function handleGet(req: NextRequest) {
  const action = req.nextUrl.searchParams.get('action')

  if (action === 'list') {
    const page = Math.max(1, parseInt(req.nextUrl.searchParams.get('page') || '1', 10))
    const perPage = Math.min(50, Math.max(1, parseInt(req.nextUrl.searchParams.get('per_page') || '15', 10)))
    const offset = (page - 1) * perPage

    const rows = await db.select().from(notificationBlasts)
      .orderBy(desc(notificationBlasts.createdAt))
      .limit(perPage).offset(offset)
    const [{ c }] = await db.select({ c: count() }).from(notificationBlasts)

    return ok({ blasts: rows, total: c, page, perPage, totalPages: Math.max(1, Math.ceil(c / perPage)) })
  }

  if (action === 'detail') {
    const id = req.nextUrl.searchParams.get('id')
    if (!id) return err('id diperlukan')

    const [blast] = await db.select().from(notificationBlasts).where(eq(notificationBlasts.id, id)).limit(1)
    if (!blast) return err('Batch tidak ditemukan', 404)

    const failures = await db.select({
      errorMessage: notificationBlastRecipients.errorMessage,
      count: count(),
    })
      .from(notificationBlastRecipients)
      .where(and(eq(notificationBlastRecipients.blastId, id), eq(notificationBlastRecipients.status, 'failed')))
      .groupBy(notificationBlastRecipients.errorMessage)
      .orderBy(desc(count()))

    const providers = await getProviderBreakdown(id)

    return ok({ blast, failures, providers })
  }

  if (action === 'recipients') {
    const id = req.nextUrl.searchParams.get('id')
    if (!id) return err('id diperlukan')

    const page = Math.max(1, parseInt(req.nextUrl.searchParams.get('page') || '1', 10))
    const perPage = Math.min(100, Math.max(1, parseInt(req.nextUrl.searchParams.get('per_page') || '25', 10)))
    const offset = (page - 1) * perPage

    // Telegram recipients may have no linked Gizku account (userId null) since
    // the "Semua User" blast now reaches every bot user — left join both
    // identities so those rows still show up, falling back to their Telegram
    // handle/name for display instead of the app username.
    const rows = await db.select({
      id: notificationBlastRecipients.id,
      username: users.username,
      telegramUsername: telegramUsers.username,
      telegramFirstName: telegramUsers.firstName,
      email: notificationBlastRecipients.email,
      provider: notificationBlastRecipients.provider,
      status: notificationBlastRecipients.status,
      errorMessage: notificationBlastRecipients.errorMessage,
      providerMessageId: notificationBlastRecipients.providerMessageId,
      providerResponse: notificationBlastRecipients.providerResponse,
      receiptCheckedAt: notificationBlastRecipients.receiptCheckedAt,
      sentAt: notificationBlastRecipients.sentAt,
      clickedAt: notificationBlastRecipients.clickedAt,
      readAt: notificationBlastRecipients.readAt,
    })
      .from(notificationBlastRecipients)
      .leftJoin(users, eq(users.id, notificationBlastRecipients.userId))
      .leftJoin(telegramUsers, eq(telegramUsers.telegramId, notificationBlastRecipients.telegramUserId))
      .where(eq(notificationBlastRecipients.blastId, id))
      .orderBy(notificationBlastRecipients.status, users.username)
      .limit(perPage).offset(offset)

    const [{ c }] = await db.select({ c: count() }).from(notificationBlastRecipients)
      .where(eq(notificationBlastRecipients.blastId, id))

    return ok({ recipients: rows, total: c, page, perPage, totalPages: Math.max(1, Math.ceil(c / perPage)) })
  }

  if (action === 'image_info') {
    const url = req.nextUrl.searchParams.get('url') || ''
    const bytes = await imageSizeBytes(url)
    return ok({ bytes, tooLarge: bytes !== null && bytes > BANNER_MAX_BYTES })
  }

  if (action === 'estimate') {
    const channel = resolveChannel(req.nextUrl.searchParams.get('channel'))
    const targetType = req.nextUrl.searchParams.get('target_type') || 'all'
    const usernamesParam = req.nextUrl.searchParams.get('usernames') || ''
    // Telegram usernames keep their original casing (matched exactly against
    // telegram_users) — app usernames (push) and email addresses are lowercased.
    const usernames = usernamesParam.split(',').map(u => u.trim()).filter(Boolean).map(u => channel === 'telegram' ? u : u.toLowerCase())
    const estimate = await estimateRecipients(channel, targetType, targetType === 'specific' ? usernames : null)
    return ok(estimate)
  }

  if (action === 'duplicate_source') {
    const id = req.nextUrl.searchParams.get('id')
    if (!id) return err('id diperlukan')
    const a = await getDuplicateAudience(id)
    if (!a) return err('Batch tidak ditemukan', 404)
    const { source } = a
    // Email: penerima yang berhenti menerima email blast tidak ikut dihitung.
    const sizeOf = async (keys: string[]) => (source.channel === 'email' ? (await resolveEmailTargets('list', keys)).length : keys.length)
    const [all, excludeFailed, onlyFailed] = await Promise.all([sizeOf(a.keys.all), sizeOf(a.keys.exclude_failed), sizeOf(a.keys.only_failed)])
    return ok({
      blast: {
        id: source.id, channel: source.channel, batchName: source.batchName, title: source.title, body: source.body,
        fromAddress: source.fromAddress, targetType: source.targetType, targetUsernames: source.targetUsernames, status: source.status,
        titleEn: source.titleEn, bodyEn: source.bodyEn, imageUrl: source.imageUrl, iconUrl: source.iconUrl,
        linkType: source.linkType, linkValue: source.linkValue, delivery: source.delivery,
        emailBlocks: source.emailBlocks, detailBlocks: source.detailBlocks,
      },
      audience: {
        hasRecipients: a.hasRecipients,
        all,
        excludeFailed,
        onlyFailed,
      },
    })
  }

  if (action === 'lookup_username') {
    const channel = req.nextUrl.searchParams.get('channel') === 'telegram' ? 'telegram' : 'push'
    const q = (req.nextUrl.searchParams.get('q') || '').trim()
    if (q.length < 2) return ok({ suggestions: [] })
    const suggestions = await searchUsernamesForChannel(channel, q)
    return ok({ suggestions })
  }

  if (action === 'resolve_username') {
    const channel = req.nextUrl.searchParams.get('channel') === 'telegram' ? 'telegram' : 'push'
    const value = req.nextUrl.searchParams.get('value') || ''
    const resolved = await resolveUsernameForChannel(channel, value)
    if (!resolved) {
      return err(channel === 'telegram'
        ? `Username Telegram tidak ditemukan: ${value}`
        : `Username tidak ditemukan: ${value}`, 404)
    }
    return ok(resolved)
  }

  return err('Action tidak dikenal')
}

export async function POST(req: NextRequest) {
  const authError = await requireAdmin(req)
  if (authError) return authError

  try {
    return await handlePost(req)
  } catch (e) {
    console.error('[admin/blast POST]', e)
    return jsonErr('Gagal memproses permintaan blast notifikasi. Pastikan migration sql/004_create_push_notifications.sql dan sql/016_email_blast.sql sudah dijalankan di database ini.')
  }
}

async function handlePost(req: NextRequest) {
  const action = req.nextUrl.searchParams.get('action')

  if (action === 'create') {
    const body = await req.json()
    const channel = resolveChannel(body.channel)
    const batchName = String(body.batchName ?? '').trim()
    const title = channel === 'telegram' ? '' : String(body.title ?? '').trim()
    let messageBody = String(body.body ?? '').trim()
    const targetType = body.targetType === 'specific' ? 'specific' : body.targetType === 'list' ? 'list' : 'all'
    const scheduledAtRaw = body.scheduledAt ? new Date(body.scheduledAt) : null
    const maxBodyLength = channel === 'telegram' ? MAX_TELEGRAM_BODY_LENGTH : MAX_BODY_LENGTH

    const fromAddress = channel === 'email' ? (body.fromAddress === 'marketing' ? 'marketing' : 'support') : null

    if (!batchName) return err('Nama batch diperlukan')
    if (channel === 'push' && !title) return err('Judul notifikasi diperlukan')
    if (channel === 'email' && !title) return err('Subjek email diperlukan')
    // Email: isinya blok. body diisi versi teksnya untuk daftar, pencarian, dan email teks biasa.
    let emailBlocks: EmailBlock[] | null = null
    if (channel === 'email') {
      const read = readEmailBlocks(body.blocks)
      if (!read.ok) return err(read.error)
      emailBlocks = read.blocks
      messageBody = emailBlocksToText(read.blocks)
    } else {
      if (!messageBody) return err(channel === 'telegram' ? 'Isi chat Telegram diperlukan' : 'Isi pesan diperlukan')
      if (messageBody.length > maxBodyLength) return err(`Isi pesan maksimum ${maxBodyLength} karakter`)
    }
    if (channel === 'telegram') {
      const { images, text } = splitTelegramBody(messageBody)
      if (images.length > TELEGRAM_MAX_IMAGES) return err(`Maksimal ${TELEGRAM_MAX_IMAGES} gambar per pesan Telegram`)
      if (images.length === 0 && !text) return err('Isi chat Telegram diperlukan')
    }

    // Push v2: dwibahasa, gambar banner, ikon, tautan tujuan, mode kirim. Channel lain tidak memakainya.
    let titleEn = '', bodyEn = '', imageUrl: string | null = null, iconUrl: string | null = null
    let linkType: LinkType = 'detail', linkValue: string | null = null, delivery: 'push' | 'silent' = 'push'
    let detailBlocks: NotificationBlock[] | null = null
    if (channel === 'push') {
      if (title.length > MAX_PUSH_TITLE_LENGTH) return err(`Judul maksimum ${MAX_PUSH_TITLE_LENGTH} karakter`)
      titleEn = String(body.titleEn ?? '').trim()
      bodyEn = String(body.bodyEn ?? '').trim()
      if (titleEn.length > MAX_PUSH_TITLE_LENGTH) return err(`Judul English maksimum ${MAX_PUSH_TITLE_LENGTH} karakter`)
      if (bodyEn.length > MAX_BODY_LENGTH) return err(`Isi English maksimum ${MAX_BODY_LENGTH} karakter`)
      // Versi English boleh kosong seluruhnya, tapi tidak boleh setengah terisi.
      if (!!titleEn !== !!bodyEn) return err('Versi English harus mengisi judul dan isi, atau dikosongkan dua-duanya')

      const httpsOrNull = (raw: unknown, label: string): string | null | Response => {
        const v = typeof raw === 'string' ? raw.trim() : ''
        if (!v) return null
        try { if (new URL(v).protocol !== 'https:') throw new Error() } catch { return err(`URL ${label} tidak valid`) }
        return v
      }
      const img = httpsOrNull(body.imageUrl, 'gambar'); if (img instanceof Response) return img; imageUrl = img
      if (imageUrl) {
        // FCM membuang gambar > ±1 MB tanpa error, jadi tolak di sini daripada banner diam-diam tanpa gambar.
        const bytes = await imageSizeBytes(imageUrl)
        if (bytes !== null && bytes > BANNER_MAX_BYTES) {
          return err(`Gambar banner ${fmtMB(bytes)} melebihi batas 1 MB untuk push Android. Ganti dengan gambar yang lebih kecil.`)
        }
      }
      const icon = httpsOrNull(body.iconUrl, 'ikon'); if (icon instanceof Response) return icon; iconUrl = icon

      delivery = body.delivery === 'silent' ? 'silent' : 'push'
      linkType = LINK_TYPES.includes(body.linkType) ? body.linkType : 'detail'
      if (linkType === 'screen') {
        linkValue = String(body.linkValue ?? '')
        if (!NOTIFICATION_SCREENS.some(sc => sc.key === linkValue)) return err('Halaman tujuan tidak dikenal')
      } else if (linkType === 'url') {
        linkValue = String(body.linkValue ?? '').trim()
        const check = checkWhitelistedUrl(linkValue, await getWhitelistEntries())
        if (!check.ok) return err(urlCheckError(check))
      }
      // Isi halaman hanya dipakai kalau tujuannya Detail notifikasi.
      if (linkType === 'detail' && body.detailBlocks != null) {
        const read = readNotificationBlocks(body.detailBlocks, await getWhitelistEntries())
        if (!read.ok) return err(read.error)
        detailBlocks = read.blocks
      }
    }

    if (scheduledAtRaw && isNaN(scheduledAtRaw.getTime())) return err('Waktu pengiriman tidak valid')
    if (scheduledAtRaw && scheduledAtRaw.getTime() < Date.now() - 60_000) return err('Waktu pengiriman tidak boleh di masa lalu')

    let targetUsernames: string[] | null = null
    if (targetType === 'list') {
      // Duplikat: penerima diambil dari log batch sumber di server (bukan
      // dari client), jadi tidak kena batas 10/100 target manual.
      const sourceId = typeof body.duplicateFrom?.id === 'string' ? body.duplicateFrom.id : ''
      const mode = DUPLICATE_MODES.includes(body.duplicateFrom?.mode) ? body.duplicateFrom.mode as DuplicateMode : 'all'
      if (!sourceId) return err('Batch sumber duplikat diperlukan')
      const a = await getDuplicateAudience(sourceId)
      if (!a) return err('Batch sumber tidak ditemukan', 404)
      if (a.source.channel !== channel) return err('Channel harus sama dengan batch sumber untuk memakai daftar penerimanya')
      targetUsernames = a.keys[mode]
      if (targetUsernames.length === 0) {
        return err(mode === 'only_failed' ? 'Tidak ada penerima yang gagal di batch sumber' : 'Tidak ada penerima tersisa untuk dikirimi')
      }
    }
    if (targetType === 'specific') {
      if (channel === 'email') {
        // Target email blast spesifik pakai alamat email langsung (bukan
        // username) — boleh menjangkau alamat yang tidak terhubung ke akun
        // Gizku manapun (dipakai untuk reachout support/marketing ke satu
        // atau beberapa alamat tertentu), jadi tidak dicek eksistensinya di
        // tabel users di sini (lihat resolveEmailTargets di lib/blast.ts).
        const raw: unknown[] = Array.isArray(body.targetUsernames) ? body.targetUsernames : []
        const cleaned = Array.from(new Set(raw.map(u => String(u).trim().toLowerCase()).filter(Boolean)))
        if (cleaned.length === 0) return err('Minimal 1 alamat email target diperlukan')
        if (cleaned.length > MAX_SPECIFIC_EMAIL_TARGETS) return err(`Maksimum ${MAX_SPECIFIC_EMAIL_TARGETS} alamat email per batch`)
        const invalid = cleaned.filter(e => !EMAIL_RE.test(e))
        if (invalid.length > 0) return err(`Alamat email tidak valid: ${invalid.join(', ')}`)
        targetUsernames = cleaned
      } else {
        // Chip di form compose sudah di-resolve ke identitas channel yang
        // dipilih di sisi client (lookup_username/resolve_username — username
        // app untuk push, username Telegram apa adanya untuk telegram, lihat
        // searchUsernamesForChannel/resolveUsernameForChannel di lib/blast.ts).
        // Username app selalu lowercase; username Telegram dibiarkan sesuai
        // casing aslinya di telegram_users supaya match persis saat dispatch.
        const raw: unknown[] = Array.isArray(body.targetUsernames) ? body.targetUsernames : []
        const cleaned = Array.from(new Set(
          raw.map(u => String(u).trim()).filter(Boolean).map(u => channel === 'telegram' ? u : u.toLowerCase()),
        ))
        if (cleaned.length === 0) return err('Minimal 1 username target diperlukan')
        if (cleaned.length > MAX_SPECIFIC_TARGETS) return err(`Maksimum ${MAX_SPECIFIC_TARGETS} username per batch`)

        if (channel === 'telegram') {
          const found = await db.select({ username: telegramUsers.username }).from(telegramUsers)
            .where(inArray(telegramUsers.username, cleaned))
          const foundSet = new Set(found.map(f => f.username))
          const missing = cleaned.filter(u => !foundSet.has(u))
          if (missing.length > 0) return err(`Username Telegram tidak ditemukan: ${missing.join(', ')}`)
        } else {
          const found = await db.select({ username: users.username }).from(users)
            .where(and(inArray(users.username, cleaned), eq(users.isActive, true)))
          const foundSet = new Set(found.map(f => f.username))
          const missing = cleaned.filter(u => !foundSet.has(u))
          if (missing.length > 0) return err(`Username tidak ditemukan: ${missing.join(', ')}`)
        }

        targetUsernames = cleaned
      }
    }

    const [blast] = await db.insert(notificationBlasts).values({
      batchName,
      channel,
      title,
      body: messageBody,
      titleEn, bodyEn, imageUrl, iconUrl, linkType, linkValue, delivery,
      emailBlocks, detailBlocks,
      targetType,
      targetUsernames,
      fromAddress,
      status: 'scheduled',
      scheduledAt: scheduledAtRaw,
      createdBy: 'admin',
    }).returning()

    // Kirim langsung kalau tidak dijadwalkan (atau waktunya sudah lewat/sekarang).
    if (!scheduledAtRaw || scheduledAtRaw.getTime() <= Date.now()) {
      await dispatchBlast(blast.id)
    }

    return ok({ message: 'Batch notifikasi dibuat', blastId: blast.id })
  }

  if (action === 'cancel') {
    const { id } = await req.json()
    if (!id) return err('id diperlukan')

    const updated = await db.update(notificationBlasts)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(and(eq(notificationBlasts.id, id), eq(notificationBlasts.status, 'scheduled')))
      .returning({ id: notificationBlasts.id })

    if (updated.length === 0) return err('Batch tidak bisa dibatalkan (sudah terkirim atau tidak ditemukan)', 409)
    return ok({ message: 'Batch dibatalkan' })
  }

  if (action === 'check_receipts') {
    const { id } = await req.json()
    if (!id) return err('id diperlukan')

    const result = await checkPushReceipts(id)
    return ok({
      message: result.checked === 0
        ? 'Belum ada receipt baru dari Expo, coba lagi beberapa menit lagi.'
        : `${result.checked} status delivery diperbarui${result.nowFailed > 0 ? `, ${result.nowFailed} ternyata gagal terkirim` : ''}.`,
      ...result,
    })
  }

  return err('Action tidak dikenal')
}
