'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import GizkuLogo from '@/components/GizkuLogo'
import Button from '@/components/ui/Button'
import TextField from '@/components/ui/TextField'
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
    if (newPassword.length < 6) { setError(t('login.errors.passwordMin')); return }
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

  return (
    <div className="min-h-dvh bg-page flex items-center justify-center px-5 py-8">
      <div className="w-full max-w-[380px]">
        <div className="flex flex-col items-center gap-1.5 mb-7">
          <GizkuLogo size={52} />
          <div className="text-xl font-semibold text-primary tracking-tight">{t('common.appName')}</div>
        </div>

        <div className="w-full bg-surface rounded-2xl p-6 box-border" style={{ boxShadow: 'var(--shadow-hairline), var(--shadow-sm)' }}>
          <div className="text-xl font-semibold text-primary mb-4">{t('login.resetTitle')}</div>

          {done ? (
            <p className="text-sm text-secondary leading-normal">{t('login.resetSuccess')}</p>
          ) : !token ? (
            <p className="text-sm text-secondary leading-normal">{t('login.resetLinkInvalid')}</p>
          ) : (
            <form onSubmit={handleSubmit}>
              {error && (
                <div className="rounded-md px-3.5 py-2.5 text-sm mb-3.5" style={{ background: 'rgba(194,91,88,0.08)', border: '1px solid rgba(194,91,88,0.25)', color: 'var(--color-danger)' }}>
                  {error}
                </div>
              )}
              <TextField
                label={t('login.newPasswordLabel')}
                isPassword
                leadingIcon={<IconLock size={18} color="var(--color-text-tertiary)" strokeWidth={1.8} />}
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder={t('login.newPasswordPlaceholder')}
                required
                autoFocus
              />
              <TextField
                label={t('login.confirmPasswordLabel')}
                isPassword
                leadingIcon={<IconLock size={18} color="var(--color-text-tertiary)" strokeWidth={1.8} />}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder={t('login.confirmPasswordPlaceholder')}
                required
                errorText={confirmPassword && confirmPassword !== newPassword ? t('login.confirmMismatch') : undefined}
              />
              <div className="mt-1">
                <Button type="submit" loading={loading}>{t('login.resetSubmit')}</Button>
              </div>
            </form>
          )}

          <div className="mt-4 text-center">
            <Link href={done ? '/login' : token ? '/login' : '/login?tab=reset'} className="text-sm font-medium text-link">
              {done || token ? t('login.backToLogin') : t('login.requestNewLink')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
