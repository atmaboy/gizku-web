'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import ScreenHeader from '@/components/ui/ScreenHeader'
import TextField from '@/components/ui/TextField'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import { IconLock } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem('nl_token') ?? ''}` }
}

export default function ChangePasswordPage() {
  const router = useRouter()
  const { t } = useTranslation()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({})

  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  // Kirim tautan reset ke email akun tanpa logout. Sesi baru gugur setelah password benar-benar diganti.
  async function forgotPassword() {
    setSending(true)
    setNotice(null)
    const fail = (key: string) => setNotice({ ok: false, text: t(key) })
    try {
      const username: string = JSON.parse(localStorage.getItem('nl_user') ?? '{}').username ?? ''
      if (!username) { router.replace('/login'); return }
      const res = await fetch('/api/auth?action=request_password_reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: username }),
      })
      if (res.status === 429) return fail('login.errors.tooManyAttempts')
      if (!res.ok) return fail('login.errors.linkSendFailed')
      const data: { status: string; maskedEmail?: string } = await res.json()
      if (data.status === 'no_email') return fail('login.errors.resetNoEmailAccount')
      if (data.status !== 'sent' && data.status !== 'limited') return fail('login.errors.linkSendFailed')
      const key = data.status === 'sent' ? 'changePassword.resetLinkSentTo' : 'login.resetLinkLimited'
      setNotice({ ok: true, text: t(key, { email: data.maskedEmail ?? '' }) })
    } catch {
      fail('common.connectFailed')
    } finally {
      setSending(false)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const nextErrors: typeof errors = {}
    if (!current) nextErrors.current = t('changePassword.errors.currentRequired')
    if (next.length < 8) nextErrors.next = t('changePassword.errors.passwordMin')
    if (confirm !== next) nextErrors.confirm = t('changePassword.errors.confirmMismatch')
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setLoading(true)
    try {
      const res = await fetch('/api/user?action=change_password', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldPassword: current, newPassword: next }),
      })
      const data = await res.json()
      if (res.status === 401) { router.replace('/login'); return }
      if (!res.ok) { setErrors({ current: data.error || t('changePassword.errors.updateFailed') }); return }

      toast.success(t('changePassword.updateSuccess'))
      localStorage.removeItem('nl_token')
      localStorage.removeItem('nl_user')
      localStorage.removeItem('nl_must_change_password')
      router.replace('/login')
    } catch {
      setErrors({ current: t('common.connectFailed') })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <ScreenHeader title={t('changePassword.title')} onBack={() => router.push('/main/settings')} />

      <div className="flex-1 overflow-auto px-4 pt-5 pb-10">
        <Card className="p-4">
        <div className="text-sm text-secondary leading-normal mb-4">
          {t('changePassword.subtitle')}
        </div>

        <form onSubmit={submit}>
          <TextField
            label={t('changePassword.currentPasswordLabel')}
            isPassword
            leadingIcon={<IconLock size={18} color="var(--color-text-primary)" strokeWidth={1.8} />}
            value={current}
            onChange={e => { setCurrent(e.target.value); setErrors(er => ({ ...er, current: undefined })) }}
            placeholder={t('changePassword.currentPasswordPlaceholder')}
            errorText={errors.current}
          />
          <div className="flex justify-end -mt-2 mb-2">
            <button type="button" onClick={forgotPassword} disabled={sending} className="min-h-[44px] text-sm font-semibold text-link cursor-pointer disabled:text-secondary disabled:cursor-not-allowed">
              {t('login.forgotPassword')}
            </button>
          </div>
          {notice && (
            <div role={notice.ok ? 'status' : 'alert'} className={`rounded-md px-3.5 py-2.5 text-sm mb-3.5 ${notice.ok ? 'bg-brand-tint text-success' : 'bg-danger-tint text-danger-text'}`}>{notice.text}</div>
          )}
          <TextField
            label={t('changePassword.newPasswordLabel')}
            isPassword
            leadingIcon={<IconLock size={18} color="var(--color-text-primary)" strokeWidth={1.8} />}
            value={next}
            onChange={e => { setNext(e.target.value); setErrors(er => ({ ...er, next: undefined })) }}
            placeholder={t('changePassword.newPasswordPlaceholder')}
            errorText={errors.next}
          />
          <TextField
            label={t('changePassword.confirmPasswordLabel')}
            isPassword
            leadingIcon={<IconLock size={18} color="var(--color-text-primary)" strokeWidth={1.8} />}
            value={confirm}
            onChange={e => { setConfirm(e.target.value); setErrors(er => ({ ...er, confirm: undefined })) }}
            placeholder={t('changePassword.confirmPasswordPlaceholder')}
            errorText={errors.confirm}
          />

          <div className="mt-2">
            <Button type="submit" loading={loading} className="!h-14 !rounded-full">{t('changePassword.saveChanges')}</Button>
          </div>
        </form>
        </Card>
      </div>
    </div>
  )
}
