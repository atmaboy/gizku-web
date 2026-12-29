'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import ScreenHeader from '@/components/ui/ScreenHeader'
import Chip from '@/components/ui/Chip'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import TextField from '@/components/ui/TextField'
import { IconMail } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'

type Category = 'bug' | 'saran' | 'lainnya'

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem('nl_token') ?? ''}` }
}

export default function FeedbackPage() {
  const router = useRouter()
  const { t } = useTranslation()
  const [category, setCategory] = useState<Category>('bug')
  const [message, setMessage] = useState('')
  const [contact, setContact] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const CATEGORY_LABEL: Record<Category, string> = {
    bug: t('feedback.categoryBug'),
    saran: t('feedback.categorySaran'),
    lainnya: t('feedback.categoryLainnya'),
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (message.trim().length < 10) { setError(t('feedback.errors.messageMinLength')); return }

    setLoading(true)
    try {
      const parts = [`[${CATEGORY_LABEL[category]}] ${message.trim()}`]
      if (contact.trim()) parts.push(`Kontak: ${contact.trim()}`)

      const res = await fetch('/api/report', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: parts.join('\n\n') }),
      })
      const data = await res.json()
      if (res.status === 401) { router.replace('/login'); return }
      if (!res.ok) { setError(data.error || t('feedback.errors.sendFailed')); return }

      toast.success(t('feedback.submitSuccess'))
      setMessage('')
      setContact('')
      router.push('/main/settings')
    } catch {
      setError(t('common.connectFailed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <ScreenHeader title={t('feedback.title')} onBack={() => router.push('/main/settings')} />

      <div className="flex-1 overflow-auto px-4 pt-4 pb-10">
        <Card className="p-4">
          <div id="feedback-category" className="text-sm font-semibold text-primary mb-2">{t('feedback.categoryLabel')}</div>
          <div role="group" aria-labelledby="feedback-category" className="flex gap-2 mb-4 flex-wrap">
            {(Object.keys(CATEGORY_LABEL) as Category[]).map(c => (
              <Chip key={c} label={CATEGORY_LABEL[c]} selected={category === c} onClick={() => setCategory(c)} />
            ))}
          </div>

          <form onSubmit={submit}>
            <label htmlFor="feedback-message" className="block text-sm font-semibold text-primary mb-1.5">{t('feedback.messageLabel')}</label>
            <textarea
              id="feedback-message"
              value={message}
              onChange={e => { setMessage(e.target.value); setError('') }}
              placeholder={t('feedback.messagePlaceholder')}
              className="w-full box-border rounded-lg bg-surface border-none outline-none px-3.5 py-3 text-base text-primary placeholder:text-tertiary resize-none shadow-[inset_0_0_0_2px_var(--color-border-strong)] focus:shadow-[inset_0_0_0_2px_var(--color-bg-brand)]"
              style={{ minHeight: 120 }}
            />
            {error ? <div role="alert" className="text-xs text-danger-text mt-1 mb-3">{error}</div> : <div className="mb-3" />}

            <TextField
              label={t('feedback.emailOptionalLabel')}
              leadingIcon={<IconMail size={16} color="var(--color-text-primary)" />}
              value={contact}
              onChange={e => setContact(e.target.value)}
              placeholder={t('feedback.emailOptionalPlaceholder')}
            />

            <Button type="submit" loading={loading} className="!h-14 !rounded-full">{t('feedback.submit')}</Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
