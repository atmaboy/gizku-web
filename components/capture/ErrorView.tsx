'use client'

import Button from '@/components/ui/Button'
import { IconAlertCircle } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'

export default function ErrorView({ error, onRetry, onClose }: { error: string; onRetry: () => void; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col items-center justify-center gap-3 text-center py-14 px-4">
      <IconAlertCircle size={40} color="var(--color-danger)" />
      <div className="text-lg font-semibold text-primary">{t('captureModal.headerError')}</div>
      <div className="text-sm text-secondary leading-normal max-w-[280px]">{error}</div>
      <div className="w-full max-w-[260px] mt-2 flex flex-col gap-2.5">
        <Button onClick={onRetry}>{t('captureModal.errorRetry')}</Button>
        <Button variant="outline" onClick={onClose}>{t('captureModal.errorClose')}</Button>
      </div>
    </div>
  )
}
