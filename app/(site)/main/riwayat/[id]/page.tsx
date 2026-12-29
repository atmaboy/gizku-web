'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { toast } from 'sonner'
import ScreenHeader from '@/components/ui/ScreenHeader'
import Dialog from '@/components/ui/Dialog'
import Button from '@/components/ui/Button'
import { IconMeal, IconTrash, IconInfo } from '@/components/ui/icons'
import NutritionSummaryCard from '@/components/meal/NutritionSummaryCard'
import DishList from '@/components/meal/DishList'
import MealDateRow from '@/components/meal/MealDateRow'
import ExpandableText from '@/components/meal/ExpandableText'
import type { Meal } from '@/components/riwayat/types'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import { pickLocalizedText } from '@/lib/i18n/localizedAnalysis'

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem('nl_token') || ''}` }
}

export default function RiwayatDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { t, language } = useTranslation()
  const [meal, setMeal] = useState<Meal | null | undefined>(undefined)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const raw = sessionStorage.getItem(`nl_riwayat_detail_${params.id}`)
    if (!raw) { router.replace('/main/riwayat'); return }
    try {
      setMeal(JSON.parse(raw))
    } catch {
      router.replace('/main/riwayat')
    }
  }, [params.id, router])

  async function handleDelete() {
    if (!meal) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/history?id=${meal.id}`, { method: 'DELETE', headers: authHeaders() })
      if (!res.ok) { toast.error(t('riwayatDetail.errors.deleteFailed')); return }
      sessionStorage.removeItem(`nl_riwayat_detail_${meal.id}`)
      toast.success(t('riwayatDetail.deleteSuccess'))
      router.replace('/main/riwayat')
    } finally {
      setDeleting(false)
      setConfirmDelete(false)
    }
  }

  if (meal === undefined) return null
  if (meal === null) return null

  const assessment = pickLocalizedText(meal.rawAnalysis?.assessment, meal.rawAnalysis?.assessmentEn, language)
  const dishes = meal.rawAnalysis?.dishes ?? []

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <ScreenHeader title={t('riwayatDetail.title')} onBack={() => router.back()} />

      <div className="flex-1 overflow-auto p-4 pb-10 flex flex-col gap-3">
        <div className="w-full h-[220px] shrink-0 rounded-[18px] bg-sunken flex items-center justify-center overflow-hidden">
          {meal.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={meal.imageUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <IconMeal size={40} color="var(--color-text-tertiary)" />
          )}
        </div>

        <ExpandableText text={meal.dishNames.join(', ') || t('riwayatDetail.unnamedMeal')} lines={1} className="text-xl font-semibold text-primary shrink-0" />
        <MealDateRow date={meal.loggedAt} />

        <div className="shrink-0">
          <NutritionSummaryCard
            total={{
              calories: meal.totalCalories,
              protein: parseFloat(meal.totalProtein) || 0,
              carbs: parseFloat(meal.totalCarbs) || 0,
              fat: parseFloat(meal.totalFat) || 0,
            }}
            healthScore={meal.rawAnalysis?.healthScore}
            assessment={assessment}
          />
        </div>

        {dishes.length > 0 && (
          <>
            <h2 className="text-base font-semibold text-primary mt-2">{t('riwayatDetail.itemsCount', { count: dishes.length })}</h2>
            <div className="shrink-0"><DishList dishes={dishes} /></div>
          </>
        )}

        <div className="flex gap-2.5 bg-info-tint rounded-xl px-3.5 py-3">
          <IconInfo size={16} color="var(--color-icon-info)" className="shrink-0 mt-0.5" />
          <span className="text-sm text-primary leading-normal">{t('riwayatDetail.disclaimer')}</span>
        </div>

        <div className="mt-2">
          <Button variant="danger-outline" onClick={() => setConfirmDelete(true)} icon={<IconTrash size={16} color="var(--color-text-danger)" />}>
            {t('riwayatDetail.deleteThis')}
          </Button>
        </div>
      </div>

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t('riwayatDetail.confirmDeleteTitle')}
        description={t('riwayatDetail.confirmDeleteDesc')}
        actions={[
          { label: deleting ? t('riwayatDetail.deleting') : t('riwayatDetail.delete'), variant: 'danger-outline', onClick: handleDelete, loading: deleting },
          { label: t('common.cancel'), variant: 'outline', onClick: () => setConfirmDelete(false) },
        ]}
      />
    </div>
  )
}
