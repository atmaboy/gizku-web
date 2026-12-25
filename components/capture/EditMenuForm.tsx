'use client'

import Button from '@/components/ui/Button'
import { IconCheck, IconTrash } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import type { AnalysisResult } from './types'

const inputClass = 'w-full box-border h-[38px] rounded-md bg-surface shadow-hairline border-none outline-none px-3 text-base text-primary mb-2'

export default function EditMenuForm({ editResult, saving, onChange, onCancel, onApply }: {
  editResult: AnalysisResult; saving: boolean; onChange: (next: AnalysisResult) => void; onCancel: () => void; onApply: () => void
}) {
  const { t } = useTranslation()
  return (
  <div className="bg-surface shadow-hairline rounded-lg p-4 mb-4">
    <div className="flex justify-between items-start mb-3.5">
      <div>
        <div className="text-base font-semibold text-primary">{t('captureModal.editMenu')}</div>
        <div className="text-xs text-secondary mt-0.5">{t('captureModal.editMenuSubtitle')}</div>
      </div>
      <button
        onClick={onCancel}
        className="text-xs font-medium text-secondary bg-muted px-3 py-1.5 rounded-sm cursor-pointer shrink-0"
      >
        {t('captureModal.cancelChip')}
      </button>
    </div>

    {editResult.dishes.map((dish, i) => (
      <div key={i} className="bg-sunken rounded-lg p-3 mb-2.5">
        <div className="text-2xs font-semibold text-secondary uppercase tracking-[0.5px] mb-2">{t('captureModal.menuLabel', { n: i + 1 })}</div>
        <div className="text-2xs text-secondary mb-1">{t('captureModal.nameLabel')}</div>
        <input className={inputClass} value={dish.name}
          onChange={e => {
            const dishes = editResult.dishes.map((d, j) => j === i ? { ...d, name: e.target.value } : d)
            onChange({ ...editResult, dishes })
          }} />
        <div className="text-2xs text-secondary mb-1">{t('captureModal.portionLabel')}</div>
        <input className={inputClass} value={dish.portion}
          onChange={e => {
            const dishes = editResult.dishes.map((d, j) => j === i ? { ...d, portion: e.target.value } : d)
            onChange({ ...editResult, dishes })
          }} />
        <div className="flex flex-wrap gap-2">
          {(['calories', 'protein', 'carbs', 'fat'] as const).map(key => (
            <div key={key} style={{ width: 'calc(50% - 4px)' }}>
              <div className="text-2xs text-secondary mb-1">
                {key === 'calories' ? t('captureModal.caloriesLabel') : key === 'protein' ? t('captureModal.proteinLabel') : key === 'carbs' ? t('captureModal.carbsLabel') : t('captureModal.fatLabel')}
              </div>
              <input type="number" inputMode="decimal" className={inputClass} value={dish[key]}
                onChange={e => {
                  const dishes = editResult.dishes.map((d, j) => j === i ? { ...d, [key]: parseFloat(e.target.value) || 0 } : d)
                  onChange({ ...editResult, dishes })
                }} />
            </div>
          ))}
        </div>
        {editResult.dishes.length > 1 && (
          <button
            onClick={() => onChange({ ...editResult, dishes: editResult.dishes.filter((_, j) => j !== i) })}
            className="flex items-center gap-1.5 mt-2.5 cursor-pointer"
          >
            <IconTrash size={13} color="var(--color-danger)" />
            <span className="text-xs" style={{ color: 'var(--color-danger)' }}>{t('captureModal.removeDish')}</span>
          </button>
        )}
      </div>
    ))}

    <div className="mb-3">
      <Button
        variant="outline"
        size="md"
        onClick={() => onChange({ ...editResult, dishes: [...editResult.dishes, { name: '', portion: '', calories: 0, protein: 0, carbs: 0, fat: 0 }] })}
      >
        {t('captureModal.addDish')}
      </Button>
    </div>

    <Button onClick={onApply} loading={saving} icon={<IconCheck size={16} color="#fff" />}>
      {t('captureModal.applySave')}
    </Button>
  </div>
  )
}
