'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import Dialog from '@/components/ui/Dialog'
import Button from '@/components/ui/Button'
import { useModal } from '@/components/ui/useModal'
import MealEditor from '@/components/meal/MealEditor'
import { CAPTURE_MENU_ID, CaptureContext, MEAL_SAVED_EVENT } from './CaptureContext'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import AnalyzingView from './AnalyzingView'
import CaptureMenu from './CaptureMenu'
import CorrectionSheet from './CorrectionSheet'
import ErrorView, { type ErrorKind } from './ErrorView'
import ResultView from './ResultView'
import { flaggedSource } from './FlaggedPhotoCard'
import { compressImage, makeThumbnail } from './image'
import type { AnalysisResult, Dish } from './types'

type Step = 'idle' | 'analyzing' | 'error' | 'result'

/** Jeda supaya 100% dan kalimat penutup sempat terbaca. */
const CLOSING_MS = 600

/** Hasil yang sudah ada saat "Foto ulang": dikembalikan kalau analisa penggantinya dibatalkan. */
type Previous = { dataUrl: string; base64: string; mime: string; result: AnalysisResult; savedMealId: string; capturedAt: string }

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
  /** Naik setiap kali analisa dimulai atau dibatalkan; jawaban dari putaran lama diabaikan. */
  const runRef = useRef(0)
  const previousRef = useRef<Previous | null>(null)

  const [menuOpen, setMenuOpen] = useState(false)
  const [step, setStep] = useState<Step>('idle')
  const [imgBase64, setImgBase64] = useState('')
  const [imgMime, setImgMime] = useState('image/jpeg')
  const [imageDataUrl, setImageDataUrl] = useState('')
  const [capturedAt, setCapturedAt] = useState('')
  const [errorKind, setErrorKind] = useState<ErrorKind>('server')
  const [error, setError] = useState('')
  const [result, setResult] = useState<AnalysisResult | null>(null)
  const [analysisDone, setAnalysisDone] = useState(false)
  const [quotaLeft, setQuotaLeft] = useState<number | null>(null)

  const [savedMealId, setSavedMealId] = useState<string | null>(null)
  const [autoSaving, setAutoSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const imageHashRef = useRef<string | undefined>(undefined)

  const [correcting, setCorrecting] = useState(false)
  const [reanalyzing, setReanalyzing] = useState(false)
  const [editor, setEditor] = useState<{ index?: number } | null>(null)
  const [patchingManual, setPatchingManual] = useState(false)
  const [retakeOpen, setRetakeOpen] = useState(false)

  function authHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${localStorage.getItem('nl_token') ?? ''}` }
  }

  function handle401() {
    localStorage.removeItem('nl_token')
    localStorage.removeItem('nl_user')
    router.replace('/login')
  }

  function resetState() {
    runRef.current++
    imageHashRef.current = undefined
    setStep('idle')
    setImgBase64('')
    setImgMime('image/jpeg')
    setImageDataUrl('')
    setCapturedAt('')
    setResult(null)
    setError('')
    setAnalysisDone(false)
    setSavedMealId(null)
    setAutoSaving(false)
    setSaveFailed(false)
    setCorrecting(false)
    setReanalyzing(false)
    setEditor(null)
    setPatchingManual(false)
    setRetakeOpen(false)
  }

  function closeOverlay() {
    if (savedMealId || previousRef.current) window.dispatchEvent(new Event(MEAL_SAVED_EVENT))
    previousRef.current = null
    resetState()
    busyRef.current = false
  }

  /** Kembali ke hasil sebelum "Foto ulang". */
  function restorePrevious() {
    const prev = previousRef.current
    if (!prev) return false
    previousRef.current = null
    resetState()
    setImageDataUrl(prev.dataUrl)
    setImgBase64(prev.base64)
    setImgMime(prev.mime)
    setCapturedAt(prev.capturedAt)
    setResult(prev.result)
    setSavedMealId(prev.savedMealId)
    setStep('result')
    busyRef.current = false
    return true
  }

  /** Batal saat menganalisa atau di layar gagal: hasilnya dibuang, tidak masuk Riwayat. */
  function cancelAnalysis() {
    if (step === 'analyzing' && analysisDone) return
    if (!restorePrevious()) closeOverlay()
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

  function retake(from: 'camera' | 'gallery') {
    setRetakeOpen(false)
    if (!result || !savedMealId) return
    previousRef.current = { dataUrl: imageDataUrl, base64: imgBase64, mime: imgMime, result, savedMealId, capturedAt }
    busyRef.current = false
    if (from === 'camera') cameraRef.current?.click()
    else galleryRef.current?.click()
  }

  function showError(kind: ErrorKind, message: string) {
    setErrorKind(kind)
    setError(message)
    setStep('error')
  }

  async function handleFile(file: File) {
    if (busyRef.current) return
    busyRef.current = true
    resetState()
    setCapturedAt(new Date().toISOString())
    const run = runRef.current
    const fail = () => {
      if (run !== runRef.current) return
      busyRef.current = false
      showError('server', t('captureModal.errors.imageFailed'))
    }
    const reader = new FileReader()
    reader.onerror = fail
    reader.onload = async e => {
      try {
        const preview = e.target?.result as string
        setImageDataUrl(preview)
        setStep('analyzing')
        const { base64, mime } = await compressImage(file)
        if (run !== runRef.current) return
        setImgBase64(base64)
        setImgMime(mime)
        await doAnalyze(base64, mime, preview)
      } catch {
        fail()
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

  async function autoSaveNew(analysis: AnalysisResult, imgDataUrl: string) {
    setAutoSaving(true)
    setSaveFailed(false)
    try {
      const thumbnail = imgDataUrl ? await makeThumbnail(imgDataUrl) : null
      // Foto ulang: simpanan lama diganti, bukan ditambah.
      const replacesId = previousRef.current?.savedMealId
      const res = await fetch('/api/history', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ analysis, imageDataUrl: thumbnail, imageHash: imageHashRef.current, replacesId }),
      })
      if (res.status === 401) { handle401(); return }
      if (!res.ok) { setSaveFailed(true); toast.error(t('captureModal.errors.saveFailed')); return }
      const data = await res.json() as { meal?: { id: string } }
      previousRef.current = null
      setSavedMealId(data.meal?.id ?? null)
      window.dispatchEvent(new Event(MEAL_SAVED_EVENT))
    } catch {
      setSaveFailed(true)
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

  async function analyzeWithCorrection(correction: string) {
    if (!imgBase64 || !correction) return
    setReanalyzing(true)
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imgBase64, mimeType: imgMime, correction }),
      })
      const data = await res.json() as { analysis?: AnalysisResult; error?: string; usage?: { remaining?: number } }
      if (res.status === 401) { handle401(); return }
      if (res.status === 429) { toast.error(t('captureModal.quotaTitle')); return }
      if (!res.ok || !data.analysis) { toast.error(t('captureModal.errors.reanalyzeFailed')); return }

      const analysis: AnalysisResult = data.analysis
      setQuotaLeft(data.usage?.remaining ?? null)
      setResult(analysis)
      setCorrecting(false)
      await patchMeal(analysis)
      toast.success(t('captureModal.success.correctionUpdated'))
    } catch {
      toast.error(t('common.connectFailed'))
    } finally {
      setReanalyzing(false)
    }
  }

  async function applyManualEdit(dishes: Dish[]) {
    if (!result) return
    setPatchingManual(true)
    try {
      const updated: AnalysisResult = { ...result, dishes, total: recalc(dishes) }
      await patchMeal(updated)
      setResult(updated)
      setEditor(null)
      toast.success(t('captureModal.success.menuUpdated'))
    } catch {
      toast.error(t('captureModal.errors.updateHistoryFailed'))
    } finally {
      setPatchingManual(false)
    }
  }

  async function doAnalyze(base64: string, mime: string, dataUrl: string) {
    const run = ++runRef.current
    setError('')
    setAnalysisDone(false)
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64, mimeType: mime }),
      })
      const data = await res.json() as { analysis?: AnalysisResult; imageHash?: string; code?: string; usage?: { remaining?: number } }
      if (run !== runRef.current) return
      if (res.status === 401) { handle401(); return }
      if (data.code === 'quota_exceeded' || (res.status === 429 && !data.code)) {
        setQuotaLeft(0)
        showError('quota', t('captureModal.quotaBody'))
        return
      }
      if (!res.ok || !data.analysis) { showError('server', t('captureModal.errors.serverBusy')); return }

      const analysis: AnalysisResult = data.analysis
      imageHashRef.current = data.imageHash
      setQuotaLeft(data.usage?.remaining ?? null)
      setResult(analysis)
      setAnalysisDone(true)
      const saving = autoSaveNew(analysis, dataUrl)
      await new Promise(resolve => setTimeout(resolve, CLOSING_MS))
      if (run === runRef.current) setStep('result')
      await saving
    } catch {
      if (run === runRef.current) showError('connection', t('captureModal.errors.connectionFailed'))
    }
  }

  function retryAnalyze() {
    if (!imgBase64) { cancelAnalysis(); return }
    setStep('analyzing')
    doAnalyze(imgBase64, imgMime, imageDataUrl)
  }

  function requestQuota() {
    closeOverlay()
    router.push('/main/limit/new')
  }

  const overlayOpen = step !== 'idle'
  const overlayRef = useModal<HTMLDivElement>(overlayOpen, () => {
    if (step === 'result') closeOverlay()
    else cancelAnalysis()
  })

  const headerTitle = step === 'result'
    ? t('captureModal.headerResult')
    : step === 'analyzing'
      ? t('captureModal.headerAnalyzing')
      : t(errorKind === 'quota' ? 'captureModal.headerQuota' : 'captureModal.headerError')

  const canRetake = !!result && !!flaggedSource(result.imageSource) && !!savedMealId && !saveFailed && quotaLeft !== 0

  return (
    <CaptureContext.Provider value={{ openCaptureMenu, toggleCaptureMenu, menuOpen }}>
      {children}

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleFile(f) }} />
      <input ref={galleryRef} type="file" accept="image/*" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleFile(f) }} />

      <CaptureMenu open={menuOpen} onClose={closeCaptureMenu} onCamera={pickCamera} onGallery={pickGallery} />

      {overlayOpen && (
        <div ref={overlayRef} role="dialog" aria-modal="true" aria-label={headerTitle} tabIndex={-1}
          className="fixed inset-0 z-[260] max-w-[480px] mx-auto bg-page flex flex-col outline-none">
          <div className="px-4 pb-3 border-b border-border bg-surface" style={{ paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))' }}>
            <h2 className="text-lg font-semibold text-primary">{headerTitle}</h2>
            {step === 'result' && savedMealId && !saveFailed && (
              <div className="text-xs text-secondary">{t('captureModal.savedAuto')}</div>
            )}
          </div>

          {step === 'analyzing' && <AnalyzingView done={analysisDone} onCancel={cancelAnalysis} />}
          {step === 'error' && (
            <ErrorView
              kind={errorKind}
              message={error}
              imageDataUrl={imageDataUrl}
              onPrimary={errorKind === 'quota' ? requestQuota : retryAnalyze}
              onClose={cancelAnalysis}
            />
          )}
          {step === 'result' && result && (
            <ResultView
              result={result}
              imageDataUrl={imageDataUrl}
              capturedAt={capturedAt}
              saving={autoSaving}
              saveFailed={saveFailed}
              canRetake={canRetake}
              onRetrySave={() => autoSaveNew(result, imageDataUrl)}
              onEdit={index => setEditor({ index })}
              onCorrect={() => setCorrecting(true)}
              onRetake={() => setRetakeOpen(true)}
              onDone={closeOverlay}
            />
          )}

          {correcting && (
            <CorrectionSheet
              busy={reanalyzing}
              onClose={() => setCorrecting(false)}
              onOpenEditor={() => { setCorrecting(false); setEditor({}) }}
              onSubmit={analyzeWithCorrection}
            />
          )}
          {editor && result && (
            <MealEditor
              dishes={result.dishes}
              initialIndex={editor.index}
              saving={patchingManual}
              onCancel={() => setEditor(null)}
              onSave={applyManualEdit}
            />
          )}
          <Dialog open={retakeOpen} onClose={() => setRetakeOpen(false)} title={t('captureModal.retake')}>
            <div className="flex flex-col gap-2.5 mt-3">
              <Button onClick={() => retake('camera')}>{t('nav.takePhoto')}</Button>
              <Button variant="outline" onClick={() => retake('gallery')}>{t('nav.pickGallery')}</Button>
              <Button variant="outline" onClick={() => setRetakeOpen(false)}>{t('common.cancel')}</Button>
            </div>
          </Dialog>
        </div>
      )}
    </CaptureContext.Provider>
  )
}
