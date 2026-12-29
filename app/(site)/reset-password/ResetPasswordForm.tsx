'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import GizkuLogo from '@/components/GizkuLogo'
import Button from '@/components/ui/Button'
import TextField from '@/components/ui/TextField'
import AuthScreen from '@/components/auth/AuthScreen'
import { IconLock } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'

export default function ResetPasswordForm() {
  const { t } = useTranslation()
  const [token, setToken] = useState<string | null>(null) // null = belum dibaca
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    setToken(new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '')
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (newPassword.length < 8) { setError(t('login.errors.passwordMin')); return }
    if (newPassword !== confirmPassword) { setError(t('login.errors.confirmMismatch')); return }
    setLoading(true)
    try {
      const res = await fetch('/api/auth?action=confirm_password_reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword }),
      })
      const data = await res.json()
      if (data.code === 'invalid_reset_token') { setToken(''); return }
      if (!res.ok) { setError(data.error || t('login.errors.resetFailed')); return }
      setDone(true)
    } catch {
      setError(t('common.connectFailed'))
    } finally {
      setLoading(false)
    }
  }

  if (token === null) return null

  if (token && !done) {
    return (
      <AuthScreen title={t('login.resetTitle')} subtitle={t('login.resetNewSubtitle')} language={false}>
        <form onSubmit={handleSubmit}>
          {error && <div role="alert" className="rounded-md px-3.5 py-2.5 text-sm mb-3.5 bg-danger-tint text-danger-text">{error}</div>}
          <TextField
            label={t('login.newPasswordLabel')}
            isPassword
            leadingIcon={<IconLock size={18} color="var(--color-icon-default)" />}
            value={newPassword}
            onChange={e => setNewPassword(e.target.value)}
            placeholder={t('login.newPasswordPlaceholder')}
            required
            autoFocus
          />
          <TextField
            label={t('login.confirmPasswordLabel')}
            isPassword
            leadingIcon={<IconLock size={18} color="var(--color-icon-default)" />}
            value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
            placeholder={t('login.confirmPasswordPlaceholder')}
            required
            errorText={confirmPassword && confirmPassword !== newPassword ? t('login.confirmMismatch') : undefined}
          />
          <Button type="submit" variant="accent" loading={loading}>{t('login.resetSave')}</Button>
        </form>
        <div className="mt-3 text-center">
          <Link href="/login" className="inline-flex items-center min-h-11 text-sm font-semibold" style={{ color: 'var(--color-text-link-oninverse)' }}>
            {t('login.backToLogin')}
          </Link>
        </div>
      </AuthScreen>
    )
  }

  return (
    <div className="min-h-dvh bg-page flex items-center justify-center px-5 py-8">
      <div className="w-full max-w-[380px]">
        <div className="flex flex-col items-center gap-1.5 mb-7">
          <GizkuLogo size={52} />
          <div className="text-xl font-semibold text-primary tracking-tight">{t('common.appName')}</div>
        </div>

        <div className="w-full bg-surface rounded-2xl p-6 box-border" style={{ boxShadow: 'var(--shadow-hairline), var(--shadow-sm)' }}>
          <h1 className="text-xl font-semibold text-primary mb-4">{t('login.resetTitle')}</h1>
          <p className="text-sm text-secondary leading-normal">{done ? t('login.resetSuccess') : t('login.resetLinkInvalid')}</p>
          <div className="mt-2 text-center">
            <Link href={done ? '/login' : '/login?tab=reset'} className="inline-flex items-center min-h-11 text-sm font-medium text-link">
              {done ? t('login.backToLogin') : t('login.requestNewLink')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
