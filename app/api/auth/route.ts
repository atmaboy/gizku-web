import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { users } from '@/drizzle/schema'
import { signUserToken, verifyToken, extractToken } from '@/lib/auth'
import { hashPassword, isLegacyHash, verifyPassword } from '@/lib/password.mjs'
import { isFakeEmail } from '@/lib/emailDomain.server'
import { EMAIL_NOT_ALLOWED_CODE, EMAIL_NOT_ALLOWED_MESSAGE } from '@/lib/emailDomain'
import { ok, err, setCors } from '@/lib/utils'
import { checkMaintenance, maintenanceResponse } from '@/lib/maintenance'
import { sendVerificationEmailInBackground } from '@/lib/emailVerification'
import { getBetaOptinConfig } from '@/lib/betaOptinConfig'
import { parseAppClient, recordAppClient } from '@/lib/appClient'
import { requestPasswordReset, resetPasswordWithToken } from '@/lib/passwordReset'
import { requestLang } from '@/lib/emailLang.server'
import { revokeAccountAccess } from '@/lib/accountAccess.server'
import { createKeyedLimit } from '@/lib/rateLimiter'
import { clientIp } from '@/lib/requestIp'
import { checkOwnPassword } from '@/lib/passwordGate'
import { MIN_PASSWORD_LENGTH, PASSWORD_TOO_SHORT } from '@/lib/passwordPolicy'
import { and, eq } from 'drizzle-orm'

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

const HOUR = 60 * 60 * 1000
const resetByIp = createKeyedLimit({ max: 10, windowMs: HOUR })
const resetByIdentifier = createKeyedLimit({ max: 3, windowMs: HOUR })
const confirmByIp = createKeyedLimit({ max: 10, windowMs: HOUR / 4 })
const loginFailuresByName = createKeyedLimit({ max: 10, windowMs: HOUR / 4 })
const loginFailuresByIp = createKeyedLimit({ max: 30, windowMs: HOUR / 4 })
const registerByIp = createKeyedLimit({ max: 5, windowMs: HOUR })

const TOO_MANY = 'Terlalu banyak percobaan. Coba lagi nanti.'

export async function OPTIONS() {
  const h = new Headers(); setCors(h)
  return new Response(null, { status: 204, headers: h })
}

export async function POST(req: NextRequest) {
  const action = req.nextUrl.searchParams.get('action')

  if (action === 'login' || action === 'register') {
    const m = await checkMaintenance()
    if (m.enabled) return maintenanceResponse(m.title, m.description)
  }

  // REGISTER
  if (action === 'register') {
    const { username, password, email, betaOptin } = await req.json()
    if (!username || !password) return err('Username dan password diperlukan')
    if (username.length < 3) return err('Username minimal 3 karakter')
    if (password.length < MIN_PASSWORD_LENGTH) return err(PASSWORD_TOO_SHORT)
    if (!email) return err('Email diperlukan')
    const trimmedEmail = email.trim().toLowerCase()
    if (!isValidEmail(trimmedEmail)) return err('Format email tidak valid')
    if (isFakeEmail(trimmedEmail)) return err(EMAIL_NOT_ALLOWED_MESSAGE, 400, EMAIL_NOT_ALLOWED_CODE)

    const [existingEmail] = await db.select({ id: users.id })
      .from(users).where(eq(users.email, trimmedEmail)).limit(1)
    if (existingEmail) return err('Email sudah digunakan', 409)

    // Hanya persist opt-in kalau fitur memang aktif di Backoffice —
    // mencegah request yang dimanipulasi menandai user sebagai tester
    // padahal opsinya sedang disembunyikan/nonaktif.
    const betaOptinConfig = await getBetaOptinConfig()
    const optInBeta = betaOptinConfig.enabled && betaOptin === true

    // Hanya akun yang benar-benar jadi yang dihitung.
    const ip = clientIp(req)
    if (!registerByIp(ip)) return err(TOO_MANY, 429, 'too_many_requests')
    const hash = await hashPassword(password)
    try {
      const [user] = await db.insert(users)
        .values({
          username: username.toLowerCase().trim(),
          passwordHash: hash,
          email: trimmedEmail,
          betaOptinAndroid: optInBeta,
          betaOptinAndroidAt: optInBeta ? new Date() : null,
        })
        .returning({ id: users.id, username: users.username })
      const token = await signUserToken({ userId: user.id, username: user.username })

      // Non-blocking — verifikasi email bukan syarat menyelesaikan pendaftaran.
      sendVerificationEmailInBackground({ userId: user.id, email: trimmedEmail, username: user.username, lang: requestLang(req) })

      return ok({ token, user: { id: user.id, username: user.username } })
    } catch {
      registerByIp.release(ip)
      return err('Username sudah digunakan', 409)
    }
  }

  // LOGIN — update last_login_at on every successful login
  if (action === 'login') {
    const { username, password } = await req.json()
    if (!username || !password) return err('Username dan password diperlukan')
    const name = username.toLowerCase().trim()
    const ip = clientIp(req)
    if (!loginFailuresByIp(ip)) return err(TOO_MANY, 429, 'too_many_requests')
    if (!loginFailuresByName(name)) { loginFailuresByIp.release(ip); return err(TOO_MANY, 429, 'too_many_requests') }
    const [user] = await db.select().from(users)
      .where(eq(users.username, name)).limit(1)
    if (!user) return err('Username atau password salah', 401)
    if (!user.isActive) return err('Akun tidak aktif', 403)
    if (!(await verifyPassword(password, user.passwordHash))) return err('Username atau password salah', 401)
    loginFailuresByIp.release(ip)
    loginFailuresByName.release(name)

    if (isLegacyHash(user.passwordHash)) {
      // Syarat hash lama di WHERE: jangan menimpa password yang baru saja diganti dari perangkat lain.
      try {
        await db.update(users)
          .set({ passwordHash: await hashPassword(password) })
          .where(and(eq(users.id, user.id), eq(users.passwordHash, user.passwordHash)))
      } catch (e) {
        console.error('[auth] failed to upgrade password hash', e)
      }
    }

    // Record login timestamp (fire-and-forget — tidak boleh gagalkan login)
    db.update(users)
      .set({ lastLoginAt: new Date() })
      .where(eq(users.id, user.id))
      .catch(e => console.error('[auth] failed to update lastLoginAt', e))

    // Versi app + platform dari header X-App-* (hanya app mobile 1.2.1+); tidak pernah menggagalkan login.
    await recordAppClient(user.id, parseAppClient(req.headers))

    const token = await signUserToken({ userId: user.id, username: user.username })
    return ok({
      token,
      user: {
        id: user.id,
        username: user.username,
        dailyLimit: user.dailyLimit,
        mustChangePassword: user.mustChangePassword,   // ← flag untuk intercept di client
      },
    })
  }

  // VERIFY TOKEN
  if (action === 'verify') {
    const token = extractToken(req.headers.get('Authorization'))
    if (!token) return err('Token diperlukan', 401)
    try {
      const payload = await verifyToken(token)
      const [user] = await db.select({
        id: users.id, username: users.username,
        isActive: users.isActive, dailyLimit: users.dailyLimit,
        mustChangePassword: users.mustChangePassword,
      }).from(users).where(eq(users.id, payload.userId!)).limit(1)
      if (!user || !user.isActive) return err('Akun tidak ditemukan atau tidak aktif', 401)
      await recordAppClient(user.id, parseAppClient(req.headers))
      return ok({ valid: true, user })
    } catch {
      return err('Token tidak valid atau kadaluarsa', 401)
    }
  }

  // PING — heartbeat dari app mobile (saat dibuka / kembali ke foreground): catat versi app + terakhir terlihat.
  if (action === 'ping') {
    const token = extractToken(req.headers.get('Authorization'))
    if (!token) return err('Token diperlukan', 401)
    let userId: string | undefined
    try {
      userId = (await verifyToken(token)).userId
    } catch {
      return err('Token tidak valid atau kadaluarsa', 401)
    }
    if (!userId) return err('Token tidak valid atau kadaluarsa', 401)
    await recordAppClient(userId, parseAppClient(req.headers))
    return ok({ ok: true })
  }

  // CHANGE PASSWORD (user sudah login — Entry Point 1: Profile & Force-change pasca admin reset)
  // Konfirmasi identitas via username, bukan email
  if (action === 'change_password') {
    const token = extractToken(req.headers.get('Authorization'))
    if (!token) return err('Token diperlukan', 401)

    let payload: { userId?: string; username?: string; role: string }
    try {
      payload = await verifyToken(token)
    } catch {
      return err('Token tidak valid atau kadaluarsa', 401)
    }

    const { username, newPassword, currentPassword } = await req.json()
    if (!username || !newPassword) return err('Username dan password baru diperlukan')
    if (newPassword.length < MIN_PASSWORD_LENGTH) return err(PASSWORD_TOO_SHORT)

    const [user] = await db.select().from(users)
      .where(eq(users.id, payload.userId!)).limit(1)
    if (!user) return err('User tidak ditemukan', 404)
    if (!user.isActive) return err('Akun tidak aktif', 403)

    // Konfirmasi identitas: username harus cocok dengan yang login
    if (user.username !== username.toLowerCase().trim())
      return err('Konfirmasi username tidak cocok', 403)

    // Token saja tidak cukup untuk mengganti password, kecuali sedang dipaksa ganti setelah reset admin.
    // Pakai 400/403, bukan 401: app menganggap 401 sebagai sesi habis.
    if (!user.mustChangePassword) {
      if (typeof currentPassword !== 'string' || !currentPassword)
        return err('Perbarui aplikasi Gizku ke versi terbaru, atau ganti password lewat gizku.com.', 400, 'current_password_required')
      const check = await checkOwnPassword(user.id, currentPassword, user.passwordHash)
      if (check === 'too_many') return err(TOO_MANY, 429, 'too_many_requests')
      if (check === 'wrong') return err('Password lama salah', 403, 'wrong_password')
    }

    const hash = await hashPassword(newPassword)
    await db.update(users).set({
      passwordHash:      hash,
      passwordChangedAt: new Date(),
      passwordChangedBy: 'user',
      mustChangePassword: false,
      updatedAt:         new Date(),
    }).where(eq(users.id, user.id))
    await revokeAccountAccess(user.id)

    return ok({ message: 'Password berhasil diubah. Silakan login kembali.' })
  }

  // MINTA TAUTAN RESET (user belum login). Dengan email: jawabannya selalu sama, terdaftar atau tidak.
  // Dengan username: statusnya diberitahukan (email disamarkan), supaya user tahu harus cek di mana.
  if (action === 'request_password_reset') {
    const { identifier } = await req.json()
    if (typeof identifier !== 'string' || !identifier.trim()) return err('Username atau email diperlukan')
    if (!resetByIp(clientIp(req)) || !resetByIdentifier(identifier.trim().toLowerCase())) return err(TOO_MANY, 429, 'too_many_requests')

    if (identifier.includes('@')) {
      // Tidak ditunggu: lama respons tidak boleh membocorkan apakah emailnya terdaftar.
      void requestPasswordReset(identifier, requestLang(req)).catch(e => console.error('[auth] gagal mengirim tautan reset', e))
      return ok({ status: 'check_email' })
    }
    try {
      return ok(await requestPasswordReset(identifier, requestLang(req)))
    } catch (e) {
      console.error('[auth] gagal mengirim tautan reset', e)
      return err('Gagal mengirim email. Coba lagi nanti.', 502, 'send_failed')
    }
  }

  // PASSWORD BARU dari tautan email
  if (action === 'confirm_password_reset') {
    const { token, newPassword } = await req.json()
    if (typeof token !== 'string' || !token || typeof newPassword !== 'string') return err('Tautan dan password baru diperlukan')
    if (newPassword.length < MIN_PASSWORD_LENGTH) return err(PASSWORD_TOO_SHORT)
    if (!confirmByIp(clientIp(req))) return err(TOO_MANY, 429, 'too_many_requests')
    if (!(await resetPasswordWithToken(token, newPassword))) return err('Tautan tidak berlaku atau sudah kedaluwarsa', 400, 'invalid_reset_token')
    return ok({ message: 'Password berhasil direset. Silakan masuk dengan password baru.' })
  }

  // RESET PASSWORD (lama) — ditolak permanen: mengganti password hanya dengan username, tanpa bukti
  // kepemilikan akun. App mobile lama masih memanggilnya dan menampilkan pesan ini apa adanya.
  if (action === 'reset_password') {
    return err('Untuk reset password, buka gizku.com lalu pilih "Lupa password?".', 403, 'reset_disabled')
  }

  return err('Action tidak dikenal')
}
