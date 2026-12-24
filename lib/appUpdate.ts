/**
 * Force & soft update app mobile: config + aturan murni (tanpa db), dipakai server dan halaman /admin/app-update.
 * Disimpan di `admin_config` key `app_update_config`. Android dan iOS diatur terpisah.
 */
import { compareSemver } from './version'

export type UpdatePlatform = 'android' | 'ios'
export type UpdateKind = 'force' | 'soft'
export type UpdateMode = 'off' | UpdateKind
export type UpdateLang = 'id' | 'en'
export type UpdateCopy = { title: string; body: string }
export type UpdateTexts = Record<UpdateLang, UpdateCopy>

export type PlatformUpdate = {
  /** Versi "Terbaru" di store. */
  latest: string | null
  rollout: boolean
  storeUrl: string
  mode: UpdateMode
  /** Versi terakhir yang kena, inklusif. */
  upTo: string | null
  audience: 'all' | 'some'
  userIds: string[]
  /** Hanya dipakai soft. */
  repeatDays: number
  /** Teks tiap jenis tetap tersimpan saat ganti pilihan. */
  copy: Record<UpdateKind, UpdateTexts>
}
export type AppUpdateConfig = Record<UpdatePlatform, PlatformUpdate>

export const UPDATE_PLATFORMS: UpdatePlatform[] = ['android', 'ios']
export const PLATFORM_NAME: Record<UpdatePlatform, string> = { android: 'Android', ios: 'iOS' }
export const MAX_UPDATE_USERS = 200
export const REPEAT_DAYS = { min: 1, max: 30, default: 3 }
export const COPY_MAX = { title: 40, body: 80 }
/** Diganti dengan versi "Terbaru" sebelum dikirim ke app. */
export const VERSION_TOKEN = '{versi}'
export const ANDROID_STORE_URL = 'https://play.google.com/store/apps/details?id=com.gizku.app'
const STORE_HOST: Record<UpdatePlatform, string> = { android: 'play.google.com', ios: 'apps.apple.com' }

const DEFAULT_COPY: Record<UpdateKind, UpdateTexts> = {
  force: {
    id: { title: 'Update Gizku dulu, ya', body: 'Biar bisa lanjut catat makan.' },
    en: { title: 'Update Gizku to continue', body: 'Then log your meals as usual.' },
  },
  soft: {
    id: { title: 'Gizku {versi} sudah ada', body: 'Ada perbaikan di versi ini.' },
    en: { title: 'Gizku {versi} is here', body: 'A few fixes in this version.' },
  },
}

function defaultPlatform(platform: UpdatePlatform): PlatformUpdate {
  return {
    latest: null,
    rollout: false,
    storeUrl: platform === 'android' ? ANDROID_STORE_URL : '',
    mode: 'off',
    upTo: null,
    audience: 'all',
    userIds: [],
    repeatDays: REPEAT_DAYS.default,
    copy: structuredClone(DEFAULT_COPY),
  }
}

export function defaultAppUpdateConfig(): AppUpdateConfig {
  return { android: defaultPlatform('android'), ios: defaultPlatform('ios') }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const strOrNull = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)

/** Bentuk ulang input tak tepercaya. Tidak memvalidasi isinya (lihat validateAppUpdate). */
export function toPlatformUpdate(input: unknown, platform: UpdatePlatform): PlatformUpdate {
  const d = defaultPlatform(platform)
  if (!isObj(input)) return d
  const copy = isObj(input.copy) ? input.copy : {}
  const texts = (kind: UpdateKind): UpdateTexts => {
    const k = isObj(copy[kind]) ? (copy[kind] as Record<string, unknown>) : {}
    const one = (lang: UpdateLang): UpdateCopy => {
      const c = isObj(k[lang]) ? (k[lang] as Record<string, unknown>) : {}
      return {
        title: typeof c.title === 'string' ? c.title.trim() : d.copy[kind][lang].title,
        body: typeof c.body === 'string' ? c.body.trim() : d.copy[kind][lang].body,
      }
    }
    return { id: one('id'), en: one('en') }
  }
  return {
    latest: strOrNull(input.latest),
    rollout: input.rollout === true,
    storeUrl: typeof input.storeUrl === 'string' ? input.storeUrl.trim() : d.storeUrl,
    mode: input.mode === 'force' || input.mode === 'soft' ? input.mode : 'off',
    upTo: strOrNull(input.upTo),
    audience: input.audience === 'some' ? 'some' : 'all',
    userIds: Array.isArray(input.userIds)
      ? [...new Set(input.userIds.filter((u): u is string => typeof u === 'string' && u !== ''))]
      : [],
    repeatDays: typeof input.repeatDays === 'number' && Number.isFinite(input.repeatDays) ? input.repeatDays : d.repeatDays,
    copy: { force: texts('force'), soft: texts('soft') },
  }
}

/** Nilai tersimpan di admin_config. Kosong atau rusak = default, semua platform Mati. */
export function parseAppUpdateConfig(raw: string | null): AppUpdateConfig {
  if (!raw) return defaultAppUpdateConfig()
  try {
    const v: unknown = JSON.parse(raw)
    if (!isObj(v)) return defaultAppUpdateConfig()
    return { android: toPlatformUpdate(v.android, 'android'), ios: toPlatformUpdate(v.ios, 'ios') }
  } catch {
    return defaultAppUpdateConfig()
  }
}

export type UpdateDecision = {
  kind: UpdateKind
  latest: string
  storeUrl: string
  copy: UpdateTexts
  repeatDays?: number
}

export function decideUpdate(
  config: AppUpdateConfig,
  client: { platform: UpdatePlatform; version: string } | null,
  userId: string | null,
): UpdateDecision | null {
  if (!client) return null
  const c = config[client.platform]
  const { latest, upTo, mode } = c
  if (mode === 'off' || !latest || !upTo) return null
  if (compareSemver(client.version, latest) >= 0 || compareSemver(client.version, upTo) > 0) return null
  if (c.audience === 'some' && (!userId || !c.userIds.includes(userId))) return null
  const fill = (t: UpdateCopy): UpdateCopy => ({
    title: t.title.replaceAll(VERSION_TOKEN, latest),
    body: t.body.replaceAll(VERSION_TOKEN, latest),
  })
  return {
    kind: mode,
    latest,
    storeUrl: c.storeUrl,
    copy: { id: fill(c.copy[mode].id), en: fill(c.copy[mode].en) },
    ...(mode === 'soft' ? { repeatDays: c.repeatDays } : {}),
  }
}

export function validStoreUrl(url: string, platform: UpdatePlatform): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && u.hostname === STORE_HOST[platform]
  } catch {
    return false
  }
}

/**
 * Pesan galat pertama, atau null bila boleh disimpan. `versions` = storeVersions(platform).
 * Platform yang belum tayang hanya boleh menyimpan tautan store (mode Mati).
 */
export function validateAppUpdate(platform: UpdatePlatform, c: PlatformUpdate, versions: string[]): string | null {
  if (!validStoreUrl(c.storeUrl, platform)) return `Tautan harus https://${STORE_HOST[platform]}/…`
  if (c.userIds.length > MAX_UPDATE_USERS) return `Maksimal ${MAX_UPDATE_USERS} user`
  if (!Number.isInteger(c.repeatDays) || c.repeatDays < REPEAT_DAYS.min || c.repeatDays > REPEAT_DAYS.max) {
    return `Muncul lagi harus ${REPEAT_DAYS.min}–${REPEAT_DAYS.max} hari`
  }
  if (versions.length === 0) return c.mode === 'off' && !c.latest ? null : 'Belum ada versi yang tayang di store ini'
  if (!c.latest || !versions.includes(c.latest)) return 'Versi Terbaru belum tayang di store ini'
  if (!c.rollout) return 'Rollout belum 100%'
  if (c.mode === 'off') return null
  if (!c.upTo || !versions.includes(c.upTo) || compareSemver(c.upTo, c.latest) >= 0) {
    return 'Versi yang kena harus lebih lama dari Terbaru'
  }
  if (c.audience === 'some' && c.userIds.length === 0) return 'Daftar user kosong'
  const texts = [c.copy[c.mode].id, c.copy[c.mode].en]
  if (texts.some(t => !t.title.trim() || !t.body.trim())) return 'Teks ID / EN kosong'
  if (texts.some(t => t.title.length > COPY_MAX.title)) return `Judul maksimal ${COPY_MAX.title} karakter`
  if (texts.some(t => t.body.length > COPY_MAX.body)) return `Deskripsi maksimal ${COPY_MAX.body} karakter`
  return null
}

export type UpdateChangeField = 'latest' | 'storeUrl' | 'update' | 'users' | 'repeatDays' | 'copy'
export type UpdateChange = { field: UpdateChangeField; from: string; to: string }

export const CHANGE_LABEL: Record<UpdateChangeField, string> = {
  latest: 'Terbaru', storeUrl: 'Tautan', update: 'Update', users: 'User', repeatDays: 'Muncul lagi', copy: 'Teks',
}

/** "Mati", "Force ≤1.5.1, semua", "Soft ≤1.5.1, 6 user". */
export function describeMode(c: PlatformUpdate): string {
  if (c.mode === 'off') return 'Mati'
  const who = c.audience === 'some' ? `${c.userIds.length} user` : 'semua'
  return `${c.mode === 'force' ? 'Force' : 'Soft'} ≤${c.upTo}, ${who}`
}

/** Dipakai riwayat (app_update_log) dan modal konfirmasi. Isi daftar user tidak pernah ikut, hanya jumlahnya. */
export function describeChanges(before: PlatformUpdate, after: PlatformUpdate): UpdateChange[] {
  const out: UpdateChange[] = []
  const add = (field: UpdateChangeField, from: string, to: string) => out.push({ field, from, to })
  if (before.latest !== after.latest || before.rollout !== after.rollout) add('latest', before.latest ?? '', after.latest ?? '')
  if (before.storeUrl !== after.storeUrl) add('storeUrl', before.storeUrl, after.storeUrl)
  if (describeMode(before) !== describeMode(after)) add('update', describeMode(before), describeMode(after))
  else if (after.mode !== 'off' && after.audience === 'some' && [...before.userIds].sort().join() !== [...after.userIds].sort().join()) {
    add('users', `${before.userIds.length} user`, `${after.userIds.length} user`)
  }
  if (after.mode === 'soft' && before.repeatDays !== after.repeatDays) add('repeatDays', `${before.repeatDays} hari`, `${after.repeatDays} hari`)
  if (JSON.stringify(before.copy) !== JSON.stringify(after.copy)) add('copy', '', 'Diganti')
  return out
}

/** Satu baris untuk riwayat dan konfirmasi. */
export function changeText({ field, from, to }: UpdateChange): string {
  if (field === 'copy' || field === 'storeUrl') return 'Diganti'
  if (field === 'users' && from === to) return 'Daftar diganti'
  if (field === 'latest' && from === to) return to
  return from ? `${from} → ${to}` : to
}
