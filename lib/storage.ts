/**
 * Storage helper (server-side), dua driver:
 * - STORAGE_DRIVER=supabase (default): Supabase Storage REST. Dipakai selama app masih di Vercel.
 * - STORAGE_DRIVER=s3: S3-compatible (Biznet NEO Object Storage) untuk server Coolify.
 * Nama bucket lama (hero-images, report-attachments) jadi prefix key di S3, jadi path file
 * tidak berubah dan URL lama cukup diganti awalannya saat migrasi.
 */
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'

const DRIVER: 'supabase' | 's3' = process.env.STORAGE_DRIVER === 's3' ? 's3' : 'supabase'

const SUPABASE_URL     = process.env.SUPABASE_URL ?? ''
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''

const S3_BUCKET   = process.env.S3_BUCKET ?? ''
const PUBLIC_BASE = (process.env.NEXT_PUBLIC_STORAGE_PUBLIC_URL ?? '').replace(/\/+$/, '')

export const HERO_BUCKET    = 'hero-images'
export const REPORTS_BUCKET = 'report-attachments'

let s3: S3Client | null = null
function s3Client(): S3Client {
  if (!s3) {
    s3 = new S3Client({
      endpoint:       process.env.S3_ENDPOINT,
      region:         process.env.S3_REGION || 'us-east-1',
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
      credentials: {
        accessKeyId:     process.env.S3_ACCESS_KEY_ID ?? '',
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? '',
      },
    })
  }
  return s3
}

export function publicUrlFor(bucket: string, path: string): string {
  return DRIVER === 's3'
    ? `${PUBLIC_BASE}/${bucket}/${path}`
    : `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`
}

async function putObject(bucket: string, path: string, file: File | Blob) {
  const contentType = file.type || 'application/octet-stream'
  if (DRIVER === 's3') {
    await s3Client().send(new PutObjectCommand({
      Bucket:       S3_BUCKET,
      Key:          `${bucket}/${path}`,
      Body:         Buffer.from(await file.arrayBuffer()),
      ContentType:  contentType,
      ACL:          'public-read',
      CacheControl: 'public, max-age=604800',
    }))
  } else {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${bucket}/${path}`, {
      method: 'POST',
      headers: {
        Authorization:  `Bearer ${SERVICE_ROLE_KEY}`,
        'Content-Type': contentType,
        'x-upsert':     'true',
      },
      body: file,
    })
    if (!res.ok) throw new Error(`Upload storage gagal: ${res.status} — ${await res.text()}`)
  }
  return { url: publicUrlFor(bucket, path), path }
}

async function deleteObject(bucket: string, path: string) {
  if (DRIVER === 's3') {
    await s3Client().send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: `${bucket}/${path}` }))
    return
  }
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${bucket}/${path}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${SERVICE_ROLE_KEY}` },
  })
  // 404 = file sudah tidak ada, tidak perlu throw
  if (!res.ok && res.status !== 404) throw new Error(`Hapus storage gagal: ${res.status} — ${await res.text()}`)
}

// ── Hero images (API lama, nama fungsi tetap) ──
export const getPublicUrl    = (path: string) => publicUrlFor(HERO_BUCKET, path)
export const uploadHeroImage = (file: File | Blob, path: string) => putObject(HERO_BUCKET, path, file)
export const deleteHeroImage = (path: string) => deleteObject(HERO_BUCKET, path)

/** Path relatif dari URL publik, format Supabase lama maupun S3 baru. */
export function extractPathFromUrl(publicUrl: string): string | null {
  for (const marker of [`/object/public/${HERO_BUCKET}/`, `/${HERO_BUCKET}/`]) {
    const idx = publicUrl.indexOf(marker)
    if (idx !== -1) return publicUrl.slice(idx + marker.length)
  }
  return null
}

// ── Report attachments ──
let reportsBucketEnsured = false
async function ensureReportsBucket(): Promise<void> {
  if (reportsBucketEnsured || DRIVER !== 'supabase') return
  try {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/bucket`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: REPORTS_BUCKET, name: REPORTS_BUCKET, public: true,
        allowed_mime_types: [
          'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif',
          'video/mp4', 'video/quicktime', 'video/webm',
        ],
      }),
    })
    if (!res.ok && res.status !== 400 && res.status !== 409) {
      console.warn('[storage] gagal memastikan bucket report-attachments:', res.status, await res.text())
    }
  } catch (e) {
    console.warn('[storage] gagal memastikan bucket report-attachments:', e)
  }
  reportsBucketEnsured = true
}

export const getReportAttachmentPublicUrl = (path: string) => publicUrlFor(REPORTS_BUCKET, path)

export async function uploadReportAttachment(file: File | Blob, path: string) {
  await ensureReportsBucket()
  return putObject(REPORTS_BUCKET, path, file)
}

/** Hapus lampiran laporan dari URL publiknya (dipakai saat akun dihapus). URL bukan dari bucket ini diabaikan. */
export async function deleteReportAttachmentByUrl(publicUrl: string): Promise<void> {
  const marker = `/${REPORTS_BUCKET}/`
  const idx = publicUrl.indexOf(marker)
  if (idx !== -1) await deleteObject(REPORTS_BUCKET, publicUrl.slice(idx + marker.length))
}
