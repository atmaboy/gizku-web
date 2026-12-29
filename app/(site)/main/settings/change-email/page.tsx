'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import ScreenHeader from '@/components/ui/ScreenHeader'
import TextField from '@/components/ui/TextField'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import { IconMail, IconLock, IconCheck, IconClock, IconAlertCircle } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import { EMAIL_NOT_ALLOWED_CODE, isPlaceholderEmail } from '@/lib/emailDomain'

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem('nl_token') ?? ''}` }
}

export default function ChangeEmailPage() {
  const router = useRouter()
  const { t } = useTranslation()
  const [currentEmail, setCurrentEmail] = useState('')
  const [emailVerified, setEmailVerified] = useState<boolean | null>(null)
  const [next, setNext] = useState('')
  const [password, setPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [pendingEmail, setPendingEmail] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  // "Kirim ulang" mati 60 detik setelah berhasil (sama dengan app).
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState('')

  function loadProfile() {
    return fetch('/api/user?action=profile', { headers: authHeaders(), cache: 'no-store' })
      .then(res => {
        if (res.status === 401) { router.replace('/login'); return null }
        return res.json()
      })
      .then(data => {
        if (data?.user?.email) setCurrentEmail(data.user.email)
        if (data?.user) {
          setEmailVerified(Boolean(data.user.emailVerified))
          setPendingEmail(data.user.pendingEmail ?? null)
        }
      })
      .catch(() => {})
  }

  useEffect(() => {
    loadProfile()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown(n => n - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  async function cancelChange() {
    setCancelling(true)
    try {
      const res = await fetch('/api/user?action=cancel_email_change', { method: 'POST', headers: authHeaders() })
      if (res.status === 401) { router.replace('/login'); return }
      if (!res.ok) { toast.error((await res.json()).error || t('changeEmail.errors.updateFailed')); return }
      setPendingEmail(null)
      await loadProfile()
    } catch {
      toast.error(t('common.connectFailed'))
    } finally {
      setCancelling(false)
    }
  }

  async function resendVerification() {
    setResending(true)
    try {
      const res = await fetch('/api/user?action=resend_verification', {
        method: 'POST',
        headers: authHeaders(),
      })
      const data = await res.json()
      if (res.status === 401) { router.replace('/login'); return }
      if (res.status === 409) { toast.error(t('changeEmail.resendAlreadyVerified')); await loadProfile(); return }
      if (res.status === 429) { toast.error(t('changeEmail.resendRateLimited')); return }
      if (!res.ok) { toast.error(data.error || t('changeEmail.resendFailed')); return }

      setCooldown(60)
      toast.success(t('changeEmail.resendSuccess'))
    } catch {
      toast.error(t('common.connectFailed'))
    } finally {
      setResending(false)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const trimmed = next.trim().toLowerCase()
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!trimmed) { setError(t('changeEmail.errors.emailRequired')); return }
    if (!emailRegex.test(trimmed)) { setError(t('changeEmail.errors.emailInvalid')); return }
    if (isPlaceholderEmail(trimmed)) { setError(t('changeEmail.errors.emailNotAllowed')); return }
    if (!password) { setPasswordError(t('changeEmail.errors.passwordRequired')); return }

    setLoading(true)
    try {
      const res = await fetch('/api/user?action=update_email', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed, password }),
      })
      const data = await res.json()
      if (res.status === 401) { router.replace('/login'); return }
      if (data.code === 'wrong_password') { setPasswordError(t('changeEmail.errors.wrongPassword')); return }
      if (!res.ok) { setError(data.code === EMAIL_NOT_ALLOWED_CODE ? t('changeEmail.errors.emailNotAllowed') : data.error || t('changeEmail.errors.updateFailed')); return }

      if (data.pendingEmail) {
        // Email lama sudah terverifikasi: tetap aktif sampai yang baru dibuktikan.
        setPendingEmail(data.pendingEmail)
        toast.success(t('changeEmail.linkSent'))
      } else {
        setPendingEmail(null)
        toast.success(t('changeEmail.updateSuccess'))
        await loadProfile()
      }
      setNext('')
      setPassword('')
    } catch {
      setError(t('common.connectFailed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <ScreenHeader title={t('changeEmail.title')} onBack={() => router.push('/main/settings')} />

      <div className="flex-1 overflow-auto px-4 pt-4 pb-10">
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor="current-email" className="text-sm font-semibold text-primary">{t('changeEmail.currentEmailLabel')}</label>
            {currentEmail && emailVerified !== null && (
              <span className={`inline-flex items-center gap-1 h-[26px] px-2.5 rounded-pill text-xs font-semibold ${emailVerified ? 'bg-success-tint text-success' : 'bg-[#fff0e2] text-[#9a4400]'}`}>
                {emailVerified ? <IconCheck size={13} /> : <IconAlertCircle size={13} />}
                {t(emailVerified ? 'changeEmail.verified' : 'changeEmail.unverified')}
              </span>
            )}
          </div>
          <div className="h-[52px] rounded-lg bg-muted flex items-center gap-2.5 px-3.5 box-border mb-3 shadow-[inset_0_0_0_2px_var(--color-border-default)]">
            <IconMail size={16} color="var(--color-text-secondary)" />
            <input id="current-email" readOnly value={currentEmail || '—'} className="flex-1 min-w-0 bg-transparent border-none outline-none text-base text-primary" />
          </div>

          {emailVerified === false && !pendingEmail && currentEmail && (
            <div className="flex items-center justify-between flex-wrap gap-2 -mt-1 mb-2">
              <span className="text-sm text-secondary">{t('changeEmail.openInbox')}</span>
              <button
                type="button"
                onClick={resendVerification}
                disabled={resending || cooldown > 0}
                className="min-h-[44px] text-sm font-semibold text-link disabled:text-secondary cursor-pointer disabled:cursor-not-allowed"
              >
                {cooldown > 0 ? t('changeEmail.resendIn', { n: cooldown }) : t('changeEmail.resend')}
              </button>
            </div>
          )}

          {pendingEmail ? (
            <div className="rounded-lg p-3.5 flex flex-col gap-2" style={{ background: 'var(--color-bg-info-tint)' }}>
              <span className="self-start inline-flex items-center gap-1 h-6 px-2 rounded-pill bg-surface text-link text-xs font-semibold">
                <IconClock size={13} />{t('changeEmail.waiting')}
              </span>
              <div className="text-base font-semibold text-primary break-all">{pendingEmail}</div>
              <div className="flex gap-2 mt-1">
                <Button variant="outline" size="md" className="bg-surface" onClick={resendVerification} disabled={resending || cooldown > 0}>
                  {cooldown > 0 ? t('changeEmail.resendIn', { n: cooldown }) : t('changeEmail.resend')}
                </Button>
                <Button variant="outline" size="md" className="bg-surface !text-danger-text" onClick={cancelChange} disabled={cancelling}>
                  {t('changeEmail.cancelChange')}
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <TextField
                label={t('changeEmail.newEmailLabel')}
                leadingIcon={<IconMail size={16} color="var(--color-text-tertiary)" />}
                type="email"
                value={next}
                onChange={e => { setNext(e.target.value); setError('') }}
                placeholder={t('changeEmail.emailPlaceholder')}
                errorText={error}
              />
              <TextField
                label={t('changeEmail.passwordLabel')}
                isPassword
                leadingIcon={<IconLock size={16} color="var(--color-text-tertiary)" />}
                value={password}
                onChange={e => { setPassword(e.target.value); setPasswordError('') }}
                placeholder={t('changeEmail.passwordPlaceholder')}
                autoComplete="current-password"
                errorText={passwordError}
              />
              <Button type="submit" loading={loading}>{t('changeEmail.saveChanges')}</Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  )
}
