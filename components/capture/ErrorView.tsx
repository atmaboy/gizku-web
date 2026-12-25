'use client'

import Button from '@/components/ui/Button'
import { IconAlertCircle } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'

export type ErrorKind = 'quota' | 'connection' | 'server'

export default function ErrorView({ kind, message, imageDataUrl, onPrimary, onClose }: {
  kind: ErrorKind
  message: string
  imageDataUrl: string
  /** Kuota habis: ke form tambah kuota. Selain itu: analisa ulang. */
  onPrimary: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const quota = kind === 'quota'
  const title = quota
    ? t('captureModal.quotaTitle')
    : t(kind === 'connection' ? 'captureModal.connectionErrorTitle' : 'captureModal.serverErrorTitle')
  return (
    <div className="flex-1 overflow-auto flex flex-col items-center justify-center gap-4 text-center px-8 py-8">
      {imageDataUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageDataUrl} alt="" className="w-32 h-32 rounded-2xl object-cover" />
      )}
      <span className="w-14 h-14 rounded-full bg-danger-tint flex items-center justify-center" aria-hidden>
        <IconAlertCircle size={24} color="var(--color-danger-strong)" />
      </span>
      <div role="alert">
        <div className="text-xl font-semibold text-primary">{title}</div>
        <div className="text-sm text-secondary leading-normal mt-1.5">{message}</div>
      </div>
      <div className="w-full flex flex-col gap-4 mt-2">
        <Button onClick={onPrimary}>{quota ? t('captureModal.quotaCta') : t('captureModal.retryLabel')}</Button>
        <Button variant="outline" onClick={onClose}>{quota ? t('screenHeader.back') : t('common.cancel')}</Button>
      </div>
    </div>
  )
}
