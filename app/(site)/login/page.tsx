'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import BrandAnnouncement from '@/components/BrandAnnouncement'
import AuthScreen from '@/components/auth/AuthScreen'
import LegalConsentCheckbox from '@/components/LegalConsentCheckbox'
import BetaOptinToggle from '@/components/BetaOptinToggle'
import Button from '@/components/ui/Button'
import TextField from '@/components/ui/TextField'
import { IconLock, IconPerson, IconMail } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import { EMAIL_NOT_ALLOWED_CODE, isPlaceholderEmail } from '@/lib/emailDomain'

type MaintenanceInfo = { title: string; description: string } | null
type PageTab = 'login' | 'register' | 'reset'

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginPageInner />
    </Suspense>
  )
}

function LoginPageInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { t } = useTranslation()
  const [tab, setTab] = useState<PageTab>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [maintenance, setMaintenance] = useState<MaintenanceInfo>(null)
  const [agreedToTerms, setAgreedToTerms] = useState(false)
  const [consentRequired, setConsentRequired] = useState(false)
  const [betaOptin, setBetaOptin] = useState(false)

  useEffect(() => {
    const token = localStorage.getItem('nl_token')
    if (token) { router.replace('/main/riwayat'); return }
    document.documentElement.classList.remove('dark')

    const raw = localStorage.getItem('nl_maintenance')
    if (raw) {
      try { setMaintenance(JSON.parse(raw)) } catch {}
      localStorage.removeItem('nl_maintenance')
    }

    // Shareable link support — e.g. /login?tab=register opens straight
    // into the register form instead of the default login view.
    const tabParam = searchParams.get('tab')
    if (tabParam === 'register' || tabParam === 'reset') setTab(tabParam)
  }, [router, searchParams])

  function switchTab(t: PageTab) {
    setTab(t)
    setError('')
    setSuccessMsg('')
    setMaintenance(null)
    setEmail('')
    setUsername('')
    setPassword('')
    setAgreedToTerms(false)
    setBetaOptin(false)
  }

  // ── Handler: Login & Register ───────────────────────────────────────────
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    setSuccessMsg('')
    setMaintenance(null)
    try {
      if (tab === 'register') {
        const trimmedEmail = email.trim().toLowerCase()
        if (!trimmedEmail) { setError(t('login.errors.emailRequired')); setLoading(false); return }
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        if (!emailRegex.test(trimmedEmail)) { setError(t('login.errors.emailInvalid')); setLoading(false); return }
        if (isPlaceholderEmail(trimmedEmail)) { setError(t('login.errors.emailNotAllowed')); setLoading(false); return }
        if (consentRequired && !agreedToTerms) { setError(t('legalConsent.mustAgree')); setLoading(false); return }
      }

      const endpoint = tab === 'login' ? '/api/auth?action=login' : '/api/auth?action=register'
      const body: Record<string, string | boolean> = { username: username.trim().toLowerCase(), password }
      if (tab === 'register') {
        body.email = email.trim().toLowerCase()
        body.betaOptin = betaOptin
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()

      if (data.maintenance) {
        setMaintenance({
          title: data.maintenance.title || t('login.maintenanceDefaultTitle'),
          description: data.maintenance.description || t('login.maintenanceDefaultDescription'),
        })
        return
      }

      if (!res.ok) { setError(data.code === EMAIL_NOT_ALLOWED_CODE ? t('login.errors.emailNotAllowed') : data.error || t('login.errors.genericError')); return }

      localStorage.setItem('nl_token', data.token)
      localStorage.setItem('nl_user', JSON.stringify(data.user))

      // Simpan flag nl_must_change_password ke localStorage SEBELUM redirect
      // agar force-change-password/page.tsx bisa membacanya dengan benar
      if (data.user?.mustChangePassword) {
        localStorage.setItem('nl_must_change_password', 'true')
        router.replace('/main/force-change-password')
        return
      }

      // Pastikan flag dibersihkan jika user normal login (tidak perlu ganti password)
      localStorage.removeItem('nl_must_change_password')
      router.replace('/main/riwayat')
    } catch {
      setError(t('common.connectFailed'))
    } finally {
      setLoading(false)
    }
  }

  // ── Handler: minta tautan reset password (user belum login) ──────────
  async function handleReset(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSuccessMsg('')

    if (!username.trim()) { setError(t('login.errors.identifierRequired')); return }

    setLoading(true)
    try {
      const res = await fetch('/api/auth?action=request_password_reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: username.trim().toLowerCase() }),
      })
      if (res.status === 429) { setError(t('login.errors.tooManyAttempts')); return }
      if (!res.ok) { setError(t('login.errors.linkSendFailed')); return }

      const data: { status: string; maskedEmail?: string } = await res.json()
      if (data.status === 'no_email') { setError(t('login.errors.resetNoEmailAccount')); return }
      if (data.status === 'not_found') { setError(t('login.errors.usernameNotFound')); return }

      const email = data.maskedEmail ?? ''
      setSuccessMsg(
        data.status === 'sent' ? t('login.resetLinkSentTo', { email })
          : data.status === 'limited' ? t('login.resetLinkLimited', { email })
            : t('login.resetCheckEmail'),
      )
      setUsername('')
    } catch {
      setError(t('common.connectFailed'))
    } finally {
      setLoading(false)
    }
  }

  const ErrorBanner = error ? (
    <div role="alert" className="rounded-md px-3.5 py-2.5 text-sm mb-3.5 bg-danger-tint text-danger-text">{error}</div>
  ) : null

  const SuccessBanner = successMsg ? (
    <div role="status" className="rounded-md px-3.5 py-2.5 text-sm mb-3.5 bg-brand-tint text-success">{successMsg}</div>
  ) : null

  const icon = 'var(--color-icon-default)'
  const linkClass = 'min-h-11 font-semibold cursor-pointer'
  const linkStyle = { color: 'var(--color-text-link-oninverse)' }

  // ── Render: Reset Password View ───────────────────────────────────
  if (tab === 'reset') {
    return (
      <AuthScreen key="reset" title={t('login.resetTitle')} subtitle={t('login.resetSubtitle')} onBack={() => switchTab('login')}>
        {SuccessBanner}
        {ErrorBanner}
        <form onSubmit={handleReset}>
          <TextField
            label={t('login.identifierLabel')}
            leadingIcon={<IconPerson size={18} color={icon} />}
            value={username}
            onChange={e => setUsername(e.target.value)}
            placeholder={t('login.identifierPlaceholder')}
            required
            autoFocus
          />
          <Button type="submit" variant="accent" loading={loading}>{t('login.resetSubmit')}</Button>
          {error !== t('login.errors.resetNoEmailAccount') && (
            <p className="text-sm leading-normal mt-5" style={{ color: 'var(--color-text-oninverse-soft)' }}>{t('login.resetNoEmail')}</p>
          )}
        </form>
      </AuthScreen>
    )
  }

  // ── Render: Login & Register View ────────────────────────────────
  return (
    <AuthScreen
      key="auth"
      title={t(tab === 'login' ? 'login.welcomeTitle' : 'login.registerTitle')}
      subtitle={t(tab === 'login' ? 'login.welcomeSubtitle' : 'login.registerSubtitle')}
      logo={tab === 'login'}
    >
      <BrandAnnouncement />

      {maintenance && (
        <div role="status" className="rounded-lg px-[18px] py-4 mb-[18px] text-center bg-warning-tint">
          <div className="font-semibold text-sm mb-1.5 text-warning-text">{maintenance.title}</div>
          <div className="text-primary text-sm leading-normal">{maintenance.description}</div>
        </div>
      )}

      {SuccessBanner}

      <form onSubmit={handleSubmit}>
        {ErrorBanner}

        <TextField
          label={t('login.usernameLabel')}
          leadingIcon={<IconPerson size={18} color={icon} />}
          value={username}
          onChange={e => setUsername(e.target.value)}
          placeholder={t('login.usernamePlaceholder')}
          required
          autoFocus
        />

        {tab === 'register' && (
          <TextField
            label={t('login.emailLabel')}
            leadingIcon={<IconMail size={16} color={icon} />}
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder={t('login.emailPlaceholder')}
            required
          />
        )}

        <TextField
          label={t('login.passwordLabel')}
          isPassword
          leadingIcon={<IconLock size={18} color={icon} />}
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder={t(tab === 'login' ? 'login.passwordPlaceholder' : 'login.newPasswordPlaceholder')}
          required
        />

        {tab === 'login' && (
          <div className="flex justify-end -mt-2 mb-3">
            <button type="button" onClick={() => switchTab('reset')} className={`${linkClass} text-sm`} style={linkStyle}>
              {t('login.forgotPassword')}
            </button>
          </div>
        )}

        {tab === 'register' && (
          <>
            <LegalConsentCheckbox
              checked={agreedToTerms}
              onChange={setAgreedToTerms}
              onAvailabilityChange={setConsentRequired}
            />
            <BetaOptinToggle checked={betaOptin} onChange={setBetaOptin} />
          </>
        )}

        <Button type="submit" variant="accent" loading={loading} disabled={tab === 'register' && consentRequired && !agreedToTerms}>
          {tab === 'login' ? t('login.signIn') : t('login.register')}
        </Button>
      </form>

      <div className="flex justify-center items-center gap-1.5 mt-3 text-sm">
        <span style={{ color: 'var(--color-text-oninverse-soft)' }}>{tab === 'login' ? t('login.noAccount') : t('login.haveAccount')}</span>
        <button type="button" onClick={() => switchTab(tab === 'login' ? 'register' : 'login')} className={linkClass} style={linkStyle}>
          {tab === 'login' ? t('login.registerNow') : t('login.signInLink')}
        </button>
      </div>
    </AuthScreen>
  )
}
