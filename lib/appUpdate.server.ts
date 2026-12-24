/** Force & soft update: baca / simpan config (admin_config) dan riwayatnya. Aturan murni ada di lib/appUpdate.ts. */
import { and, desc, inArray, isNull, or, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { adminConfig, appUpdateLog, users } from '@/drizzle/schema'
import { getCfg } from '@/lib/admin'
import { storeVersions, type StorePlatform } from '@/lib/releaseNotes'
import { compareSemver } from '@/lib/version'
import {
  MAX_UPDATE_USERS, defaultAppUpdateConfig, describeChanges,parseAppUpdateConfig, toPlatformUpdate, validateAppUpdate,
  type AppUpdateConfig, type UpdateChange, type UpdatePlatform,
} from '@/lib/appUpdate'

export const APP_UPDATE_KEY = 'app_update_config'
export const MAX_RESOLVE_TERMS = 500
const TTL_MS = 10_000
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Versi yang bisa dipilih di backoffice. `APP_UPDATE_TEST_VERSIONS` (mis. "1.5.0,1.6.0") menambah versi
 * contoh untuk uji coba di staging tanpa menulis data palsu ke release notes. Jangan diisi di production.
 */
export function updateVersions(platform: StorePlatform): string[] {
  const test = (process.env.APP_UPDATE_TEST_VERSIONS ?? '')
    .split(',').map(v => v.trim()).filter(v => /^\d+\.\d+\.\d+$/.test(v))
  return [...new Set([...storeVersions(platform), ...test])].sort(compareSemver)
}

let cache: { config: AppUpdateConfig; ts: number } | null = null

export function invalidateAppUpdateCache() {
  cache = null
}

/** Melempar error bila database gagal dibaca: backoffice tidak boleh menimpa config dengan default. */
export async function readAppUpdateConfig(): Promise<AppUpdateConfig> {
  return parseAppUpdateConfig(await getCfg(APP_UPDATE_KEY))
}

/** Untuk app: di-cache ±10 detik, dan gagal baca berarti semua Mati. */
export async function getPublicAppUpdateConfig(): Promise<AppUpdateConfig> {
  if (cache && Date.now() - cache.ts < TTL_MS) return cache.config
  try {
    const config = await readAppUpdateConfig()
    cache = { config, ts: Date.now() }
    return config
  } catch (e) {
    console.error('[appUpdate] gagal membaca config', e)
    return defaultAppUpdateConfig()
  }
}

/** Akun yang masih ada (belum dihapus) di antara `ids`. */
async function existingUsers(ids: string[]): Promise<{ id: string; username: string }[]> {
  const valid = ids.filter(id => UUID_RE.test(id))
  if (!valid.length) return []
  return db.select({ id: users.id, username: users.username }).from(users)
    .where(and(inArray(users.id, valid), isNull(users.deletedAt)))
}

export async function getAppUpdateOverview() {
  const config = await readAppUpdateConfig()
  const found = await existingUsers([...config.android.userIds, ...config.ios.userIds])
  const usernames = Object.fromEntries(found.map(u => [u.id, u.username]))
  for (const c of [config.android, config.ios]) c.userIds = c.userIds.filter(id => id in usernames)
  const log = await db.select().from(appUpdateLog).orderBy(desc(appUpdateLog.createdAt)).limit(20)
  return {
    config,
    versions: { android: updateVersions('android'), ios: updateVersions('ios') },
    usernames,
    log: log.map(r => ({
      id: r.id,
      platform: r.platform as UpdatePlatform,
      changes: r.changes as UpdateChange[],
      createdAt: r.createdAt.toISOString(),
    })),
  }
}

/** Username atau email campuran, tanpa membedakan huruf besar kecil. */
export async function resolveUsers(terms: string[]) {
  const wanted = [...new Set(terms.map(t => t.trim().toLowerCase()).filter(Boolean))]
  if (!wanted.length) return { found: [], notFound: [] }
  const rows = await db.select({ id: users.id, username: users.username, email: users.email }).from(users)
    .where(and(
      isNull(users.deletedAt),
      or(inArray(sql`lower(${users.username})`, wanted), inArray(sql`lower(${users.email})`, wanted)),
    ))
  const matched = new Set<string>()
  const found = new Map<string, { id: string; username: string }>()
  for (const r of rows) {
    for (const key of [r.username.toLowerCase(), r.email?.toLowerCase()]) {
      if (key && wanted.includes(key)) matched.add(key)
    }
    found.set(r.id, { id: r.id, username: r.username })
  }
  return { found: [...found.values()], notFound: wanted.filter(t => !matched.has(t)) }
}

/** Simpan satu platform. Platform lain tetap seperti yang tersimpan. */
export async function saveAppUpdatePlatform(platform: UpdatePlatform, input: unknown): Promise<{ error: string } | { error: null }> {
  const current = await readAppUpdateConfig()
  const next = toPlatformUpdate(input, platform)
  // Batas diperiksa sebelum user terhapus dibuang, supaya kiriman 201 ID tidak lolos diam-diam.
  if (next.userIds.length > MAX_UPDATE_USERS) return { error: `Maksimal ${MAX_UPDATE_USERS} user` }
  const exists = new Set((await existingUsers(next.userIds)).map(u => u.id))
  next.userIds = next.userIds.filter(id => exists.has(id))
  const error = validateAppUpdate(platform, next, updateVersions(platform))
  if (error) return { error }

  const changes = describeChanges(current[platform], next)
  const value = JSON.stringify({ ...current, [platform]: next })
  await db.transaction(async tx => {
    await tx.insert(adminConfig).values({ key: APP_UPDATE_KEY, value })
      .onConflictDoUpdate({ target: adminConfig.key, set: { value, updatedAt: new Date() } })
    if (changes.length) await tx.insert(appUpdateLog).values({ platform, changes })
  })
  invalidateAppUpdateCache()
  return { error: null }
}
