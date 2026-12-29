'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import AuthScreen from '@/components/auth/AuthScreen'
import Button from '@/components/ui/Button'
import TextField from '@/components/ui/TextField'
import { IconCheck, IconLock, IconPerson } from '@/components/ui/icons'

export default function ForceChangePasswordPage() {
  const router = useRouter()
  const { t } = useTranslation()

  const [username, setUsername]         = useState('')
  const [newPassword, setNewPassword]   = useState('')
  const [confirmPass, setConfirmPass]   = useState('')
  const [loading, setLoading]           = useState(false)
  const [error, setError]               = useState('')
  const [success, setSuccess]           = useState(false)
  const [storedUsername, setStoredUsername] = useState('')

  useEffect(() => {
    const token = localStorage.getItem('nl_token')
    const userStr = localStorage.getItem('nl_user')
    if (!token || !userStr) { router.replace('/login'); return }
    try {
      const u = JSON.parse(userStr)
      // Cek flag mustChangePassword di localStorage (disimpan saat login)
      const mustChange = localStorage.getItem('nl_must_change_password')
      if (mustChange !== 'true') {
        router.replace('/main/riwayat')
        return
      }
      setStoredUsername(u.username ?? '')
    } catch {
      router.replace('/login')
    }
  }, [router])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    const trimUser = username.trim().toLowerCase()
    const trimPass = newPassword.trim()
    const trimConf = confirmPass.trim()

    if (!trimUser) { setError(t('forceChangePassword.errors.usernameRequired')); return }
    if (trimUser !== storedUsername.toLowerCase()) { setError(t('forceChangePassword.errors.usernameMismatch')); return }
    if (trimPass.length < 8) { setError(t('forceChangePassword.errors.passwordMin')); return }
    if (trimPass !== trimConf) { setError(t('forceChangePassword.errors.confirmMismatch')); return }

    setLoading(true)
    try {
      const token = localStorage.getItem('nl_token') || ''
      const res = await fetch('/api/auth?action=change_password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ username: trimUser, newPassword: trimPass }),
      })
      const data = await res.json()
      // Sesi sudah dicabut (mis. password direset lagi): kembali ke login, jangan tertahan di sini.
      if (res.status === 401) {
        localStorage.removeItem('nl_must_change_password')
        localStorage.removeItem('nl_token')
        localStorage.removeItem('nl_user')
        router.replace('/login')
        return
      }
      if (!res.ok) { setError(data.error || t('forceChangePassword.errors.updateFailed')); return }

      setSuccess(true)
      // Hapus flag & token → paksa login ulang
      localStorage.removeItem('nl_must_change_password')
      localStorage.removeItem('nl_token')
      localStorage.removeItem('nl_user')
      setTimeout(() => router.replace('/login'), 2200)
    } catch {
      setError(t('forceChangePassword.errors.connectFailed'))
    } finally {
      setLoading(false)
    }
  }

  const icon = 'var(--color-icon-default)'
  return (
    <AuthScreen title={t('forceChangePassword.cardTitle')} language={false}>
      {success ? (
        <div role="status" className="rounded-xl bg-surface p-5 text-center">
          <span className="w-14 h-14 rounded-full bg-brand-tint inline-flex items-center justify-center" aria-hidden>
            <IconCheck size={24} color="var(--color-icon-brand)" />
          </span>
          <div className="text-lg font-semibold text-primary mt-3">{t('forceChangePassword.successTitle')}</div>
          <p className="text-sm text-secondary leading-normal mt-2">{t('forceChangePassword.successBody')}</p>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-3 rounded-xl p-3.5 mb-6" style={{ background: 'var(--color-bg-inverse-raised)' }}>
            <IconLock size={18} color="var(--color-icon-active)" className="shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold" style={{ color: 'var(--color-text-link-oninverse)' }}>{t('forceChangePassword.warningTitle')}</div>
              <div className="text-sm leading-normal">{t('forceChangePassword.warningBody')}</div>
            </div>
          </div>

          {error && <div role="alert" className="rounded-md px-3.5 py-2.5 text-sm mb-3.5 bg-danger-tint text-danger-text">{error}</div>}

          <form onSubmit={handleSubmit}>
            <TextField
              label={t('forceChangePassword.usernameLabel')}
              leadingIcon={<IconPerson size={18} color={icon} />}
              value={username}
              onChange={e => { setUsername(e.target.value); setError('') }}
              placeholder={t('forceChangePassword.usernamePlaceholder')}
              autoComplete="username"
              required
            />
            <TextField
              label={t('forceChangePassword.newPasswordLabel')}
              isPassword
              leadingIcon={<IconLock size={18} color={icon} />}
              value={newPassword}
              onChange={e => { setNewPassword(e.target.value); setError('') }}
              placeholder={t('forceChangePassword.newPasswordPlaceholder')}
              autoComplete="new-password"
              required
            />
            <TextField
              label={t('forceChangePassword.confirmPasswordLabel')}
              isPassword
              leadingIcon={<IconLock size={18} color={icon} />}
              value={confirmPass}
              onChange={e => { setConfirmPass(e.target.value); setError('') }}
              placeholder={t('forceChangePassword.confirmPasswordPlaceholder')}
              autoComplete="new-password"
              required
              errorText={confirmPass && confirmPass !== newPassword ? t('forceChangePassword.confirmMismatchInline') : undefined}
            />
            <Button type="submit" variant="accent" loading={loading} disabled={!username || !newPassword || !confirmPass}>
              {loading ? t('forceChangePassword.saving') : t('forceChangePassword.save')}
            </Button>
          </form>
          <p className="text-sm leading-normal mt-4" style={{ color: 'var(--color-text-oninverse-soft)' }}>{t('forceChangePassword.securityNote')}</p>
        </>
      )}
    </AuthScreen>
  )
}
