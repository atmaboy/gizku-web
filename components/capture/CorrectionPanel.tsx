'use client'

import Button from '@/components/ui/Button'
import { IconSearch } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'

export default function CorrectionPanel({ text, busy, onTextChange, onReanalyze, onManualEdit, onCancel }: {
  text: string; busy: boolean; onTextChange: (v: string) => void; onReanalyze: () => void; onManualEdit: () => void; onCancel: () => void
}) {
  const { t } = useTranslation()
  return (
<div className="bg-surface shadow-hairline rounded-lg p-4 mb-2.5">
  <div className="flex justify-between items-start mb-3">
    <div className="text-base font-semibold text-primary">{t('captureModal.correctResult')}</div>
    <button onClick={onCancel} className="text-xs text-secondary bg-muted px-2.5 py-1 rounded-sm cursor-pointer">{t('captureModal.cancelChipShort')}</button>
  </div>

  <div className="bg-sunken rounded-lg p-3.5 mb-2.5">
    <div className="mb-2.5">
      <div className="text-sm font-semibold text-primary">{t('captureModal.correctNameTitle')}</div>
      <div className="text-xs text-secondary">{t('captureModal.correctNameSubtitle')}</div>
    </div>
    <textarea
      value={text}
      onChange={e => onTextChange(e.target.value)}
      placeholder={t('captureModal.correctPlaceholder')}
      className="w-full box-border rounded-md bg-surface shadow-hairline border-none outline-none px-3 py-2.5 text-base text-primary resize-none mb-2.5"
      style={{ minHeight: 70 }}
    />
    {text.trim() && (
      <Button size="md" loading={busy} icon={<IconSearch size={16} color="#fff" />} onClick={onReanalyze}>
        {t('captureModal.reanalyze')}
      </Button>
    )}
  </div>

  <div className="bg-sunken rounded-lg p-3.5">
    <div className="mb-2.5">
      <div className="text-sm font-semibold text-primary">{t('captureModal.manualEditTitle')}</div>
      <div className="text-xs text-secondary">{t('captureModal.manualEditSubtitle')}</div>
    </div>
    <Button variant="outline" size="md" onClick={onManualEdit}>{t('captureModal.openManualEditor')}</Button>
  </div>
</div>
  )
}
