'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import ScreenHeader from '@/components/ui/ScreenHeader'
import { CAPTURE_MENU_ID, CaptureContext, MEAL_SAVED_EVENT } from './CaptureContext'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import AnalyzingView from './AnalyzingView'
import CaptureMenu from './CaptureMenu'
import ErrorView from './ErrorView'
import ResultView from './ResultView'
import { compressImage, makeThumbnail } from './image'
import type { AnalysisResult, Dish } from './types'

type Step = 'idle' | 'analyzing' | 'error' | 'result'

export default function CaptureProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const { t } = useTranslation()
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  // Synchronous re-entrancy lock against one capture firing handleFile more
  // than once (seen on some WebView wrappers, where the file input's
  // `change` event can fire twice for a single photo) — a ref is checked
  // and set immediately, unlike `step`, which only updates after the async
  // FileReader/compress work below, leaving a window for a near-simultaneous
  // second call to slip through.
  const busyRef = useRef(false)

  const [menuOpen, setMenuOpen] = useState(false)
  const [step, setStep] = useState<Step>('idle')
  const [imgBase64, setImgBase64] = useState('')
  const [imgMime, setImgMime] = useState('image/jpeg')
  const [imageDataUrl, setImageDataUrl] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<AnalysisResult | null>(null)

  const [savedMealId, setSavedMealId] = useState<string | null>(null)
  const [autoSaving, setAutoSaving] = useState(false)

  const [showKoreksi, setShowKoreksi] = useState(false)
  const [koreksiText, setKoreksiText] = useState('')
  const [reanalyzing, setReanalyzing] = useState(false)

  const [editResult, setEditResult] = useState<AnalysisResult | null>(null)
  const [patchingManual, setPatchingManual] = useState(false)

  function authHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${localStorage.getItem('nl_token') ?? ''}` }
  }

  function handle401() {
    localStorage.removeItem('nl_token')
    localStorage.removeItem('nl_user')
    router.replace('/login')
  }

  function resetState() {
    setStep('idle')
    setImgBase64('')
    setImgMime('image/jpeg')
    setImageDataUrl('')
    setResult(null)
    setError('')
    setSavedMealId(null)
    setAutoSaving(false)
    setShowKoreksi(false)
    setKoreksiText('')
    setReanalyzing(false)
    setEditResult(null)
    setPatchingManual(false)
  }

  function closeOverlay() {
    if (savedMealId) window.dispatchEvent(new Event(MEAL_SAVED_EVENT))
    resetState()
    busyRef.current = false
  }

  function openCaptureMenu() {
    setMenuOpen(true)
  }

  // Esc menutup menu; saat terbuka, fokus pindah ke pilihan pertama.
  useEffect(() => {
    if (!menuOpen) return
    const first = document.querySelector<HTMLButtonElement>(`#${CAPTURE_MENU_ID} [data-capture-first]`)
    first?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  function toggleCaptureMenu() {
    setMenuOpen(v => !v)
  }

  function closeCaptureMenu() {
    setMenuOpen(false)
  }

  function pickCamera() {
    closeCaptureMenu()
    cameraRef.current?.click()
  }

  function pickGallery() {
    closeCaptureMenu()
    galleryRef.current?.click()
  }

  async function handleFile(file: File) {
    if (busyRef.current) return
    busyRef.current = true
    resetState()
    const reader = new FileReader()
    reader.onerror = () => {
      busyRef.current = false
      setError(t('captureModal.errors.analysisFailedDefault'))
      setStep('error')
    }
    reader.onload = async e => {
      try {
        const preview = e.target?.result as string
        setImageDataUrl(preview)
        const { base64, mime } = await compressImage(file)
        setImgBase64(base64)
        setImgMime(mime)
        setStep('analyzing')
        await doAnalyze(base64, mime, preview)
      } catch {
        busyRef.current = false
        setError(t('captureModal.errors.analysisFailedDefault'))
        setStep('error')
      }
    }
    reader.readAsDataURL(file)
  }

  function recalc(dishes: Dish[]) {
    return {
      calories: dishes.reduce((s, d) => s + d.calories, 0),
      protein: dishes.reduce((s, d) => s + d.protein, 0),
      carbs: dishes.reduce((s, d) => s + d.carbs, 0),
      fat: dishes.reduce((s, d) => s + d.fat, 0),
    }
  }

  async function autoSaveNew(analysis: AnalysisResult, imgDataUrl: string, imageHash?: string) {
    setAutoSaving(true)
    try {
      const thumbnail = imgDataUrl ? await makeThumbnail(imgDataUrl) : null
      const res = await fetch('/api/history', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ analysis, imageDataUrl: thumbnail, imageHash }),
      })
      if (res.status === 401) { handle401(); return }
      if (!res.ok) { toast.error(t('captureModal.errors.saveFailed')); return }
      const data = await res.json() as { meal?: { id: string } }
      setSavedMealId(data.meal?.id ?? null)
      toast.success(t('captureModal.success.autoSaved'))
    } catch {
      toast.error(t('captureModal.errors.saveFailed'))
    } finally {
      setAutoSaving(false)
    }
  }

  async function patchMeal(analysis: AnalysisResult) {
    if (!savedMealId) return
    const res = await fetch(`/api/history?id=${savedMealId}`, {
      method: 'PATCH',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysis }),
    })
    if (res.status === 401) { handle401(); return }
    if (!res.ok) throw new Error('patch failed')
  }

  async function analyzeWithCorrection() {
    if (!imgBase64 || !koreksiText.trim()) return
    setReanalyzing(true)
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imgBase64, mimeType: imgMime, correction: koreksiText }),
      })
      const data = await res.json() as { analysis?: AnalysisResult; error?: string }
      if (res.status === 401) { handle401(); return }
      if (res.status === 429) { toast.error(data.error ?? t('captureModal.errors.limitReachedDefault')); return }
      if (!res.ok) { toast.error(data.error ?? t('captureModal.errors.reanalyzeFailed')); return }
      if (!data.analysis) { toast.error(t('captureModal.errors.reanalyzeFailed')); return }

      const analysis: AnalysisResult = data.analysis
      setResult(analysis)
      setShowKoreksi(false)
      setKoreksiText('')
      await patchMeal(analysis)
      toast.success(t('captureModal.success.correctionUpdated'))
    } catch {
      toast.error(t('common.connectFailed'))
    } finally {
      setReanalyzing(false)
    }
  }

  async function applyManualEdit() {
    if (!editResult) return
    setPatchingManual(true)
    try {
      const total = recalc(editResult.dishes)
      const updated: AnalysisResult = { ...editResult, total }
      setResult(updated)
      setEditResult(null)
      await patchMeal(updated)
      toast.success(t('captureModal.success.menuUpdated'))
    } catch {
      toast.error(t('captureModal.errors.updateHistoryFailed'))
    } finally {
      setPatchingManual(false)
    }
  }

  async function doAnalyze(base64: string, mime: string, dataUrl: string) {
    setError('')
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64, mimeType: mime }),
      })
      const data = await res.json() as { analysis?: AnalysisResult; imageHash?: string; error?: string }
      if (res.status === 401) { handle401(); return }
      if (res.status === 429) { setError(data.error ?? t('captureModal.errors.limitReachedDefault')); setStep('error'); return }
      if (!res.ok || !data.analysis) { setError(data.error ?? t('captureModal.errors.analysisFailedDefault')); setStep('error'); return }

      const analysis: AnalysisResult = data.analysis
      setResult(analysis)
      setStep('result')
      await autoSaveNew(analysis, dataUrl, data.imageHash)
    } catch {
      setError(t('common.connectFailed'))
      setStep('error')
    }
  }

  function retryAnalyze() {
    if (!imgBase64) { closeOverlay(); return }
    setStep('analyzing')
    doAnalyze(imgBase64, imgMime, imageDataUrl)
  }

  function openFullEdit() {
    if (!result) return
    setEditResult(JSON.parse(JSON.stringify(result)) as AnalysisResult)
    setShowKoreksi(false)
  }

  return (
    <CaptureContext.Provider value={{ openCaptureMenu, toggleCaptureMenu, menuOpen }}>
      {children}

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleFile(f) }} />
      <input ref={galleryRef} type="file" accept="image/*" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleFile(f) }} />

      <CaptureMenu open={menuOpen} onClose={closeCaptureMenu} onCamera={pickCamera} onGallery={pickGallery} />

      {step !== 'idle' && (
        <div className="absolute inset-0 z-[260] bg-page flex flex-col">
          {step !== 'analyzing' && (
            <ScreenHeader
              title={step === 'result' ? t('captureModal.headerResult') : t('captureModal.headerError')}
              onBack={closeOverlay}
            />
          )}

          <div className="flex-1 overflow-auto px-4 pt-4 pb-10">
            {step === 'analyzing' && <AnalyzingView />}
            {step === 'error' && <ErrorView error={error} onRetry={retryAnalyze} onClose={closeOverlay} />}
            {step === 'result' && result && (
              <ResultView
                result={result}
                imageDataUrl={imageDataUrl}
                autoSaving={autoSaving}
                editResult={editResult}
                patchingManual={patchingManual}
                showKoreksi={showKoreksi}
                koreksiText={koreksiText}
                reanalyzing={reanalyzing}
                onEditChange={setEditResult}
                onEditCancel={() => setEditResult(null)}
                onEditApply={applyManualEdit}
                onShowKoreksi={setShowKoreksi}
                onKoreksiText={setKoreksiText}
                onReanalyze={analyzeWithCorrection}
                onManualEdit={openFullEdit}
                onClose={closeOverlay}
              />
            )}
          </div>
        </div>
      )}
    </CaptureContext.Provider>
  )
}
