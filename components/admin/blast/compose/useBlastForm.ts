'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { emailBlockError, parseEmailBlocks, serializeEmailBlocks, type EmailBlock } from '@/lib/blastEmailBlocks'
import { compressBanner } from '@/lib/clientImage'
import { BANNER_MAX_BYTES, fmtMB } from '@/lib/pushImage'
import { TELEGRAM_MAX_IMAGES, buildImageLine, isHttpUrl, splitTelegramBody } from '@/lib/blastContent'
import { NOTIFICATION_SCREENS, checkWhitelistedUrl, type LinkType, type WhitelistEntry } from '@/lib/notificationLinks'
import {
  ACCEPTED_IMAGE_TYPES, BANNER_INPUT_MAX_MB, DEFAULT_WHITELIST, EMAIL_BODY_MAX, EMAIL_RE, MAX_EMAIL_TARGETS, MAX_IMAGE_MB,
  MAX_TARGETS, PUSH_BODY_MAX, SENDER_OPTIONS, TELEGRAM_BODY_MAX, TELEGRAM_IMAGE_TYPES,
  type Channel, type DuplicateMode, type DuplicateState, type Estimate, type FromAddress, type Lang,
} from './constants'

/** Seluruh keadaan dan aturan form Buat Blast. Komponen tiap langkah hanya menampilkan. */
export function useBlastForm() {
  const router = useRouter()
  const [channel, setChannel] = useState<Channel>('push')
  const [batchName, setBatchName] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [fromAddress, setFromAddress] = useState<FromAddress>('support')
  // Push v2
  const [titleEn, setTitleEn] = useState('')
  const [bodyEn, setBodyEn] = useState('')
  const [langTab, setLangTab] = useState<Lang>('id')
  const [previewLang, setPreviewLang] = useState<Lang>('id')
  const [bannerUrl, setBannerUrl] = useState<string | null>(null)
  const [iconMode, setIconMode] = useState<'default' | 'custom'>('default')
  const [iconUrl, setIconUrl] = useState<string | null>(null)
  const [linkType, setLinkType] = useState<LinkType>('detail')
  const [screenKey, setScreenKey] = useState(NOTIFICATION_SCREENS[0].key)
  const [linkUrl, setLinkUrl] = useState('')
  const [delivery, setDelivery] = useState<'push' | 'silent'>('push')
  const [whitelist, setWhitelist] = useState<WhitelistEntry[] | null>(null)
  const [uploadingBanner, setUploadingBanner] = useState(false)
  const [bannerBytes, setBannerBytes] = useState<number | null>(null)
  const [uploadingIcon, setUploadingIcon] = useState(false)
  const bannerInputRef = useRef<HTMLInputElement>(null)
  const iconInputRef = useRef<HTMLInputElement>(null)
  const [targetType, setTargetType] = useState<'all' | 'specific'>('all')
  const [usernames, setUsernames] = useState<{ value: string; label: string }[]>([])
  const [usernameInput, setUsernameInput] = useState('')
  const [suggestions, setSuggestions] = useState<{ value: string; label: string }[]>([])
  const [resolving, setResolving] = useState(false)
  const [sendMode, setSendMode] = useState<'now' | 'schedule'>('now')
  const [date, setDate] = useState('')
  const [hour, setHour] = useState('')
  const [estimate, setEstimate] = useState<Estimate | null>(null)
  const [showConfirm, setShowConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [emailBlocks, setEmailBlocks] = useState<{ id: number; block: EmailBlock }[]>([])
  const blockId = useRef(0)
  const [duplicate, setDuplicate] = useState<DuplicateState | null>(null)
  const [loadingDuplicate, setLoadingDuplicate] = useState(false)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)

  const isEmail = channel === 'email'
  const isPush = channel === 'push'
  const maxTargets = isEmail ? MAX_EMAIL_TARGETS : MAX_TARGETS
  const isTelegram = channel === 'telegram'
  const bodyMax = isEmail ? EMAIL_BODY_MAX : isTelegram ? TELEGRAM_BODY_MAX : PUSH_BODY_MAX
  const imageTypes = isTelegram ? TELEGRAM_IMAGE_TYPES : ACCEPTED_IMAGE_TYPES
  const telegramImageCount = isTelegram ? splitTelegramBody(body).images.length : 0
  const dupActive = !!duplicate && duplicate.channel === channel
  const dupCount = duplicate ? duplicate.counts[duplicate.mode] : 0

  const withId = (block: EmailBlock) => ({ id: ++blockId.current, block })
  /** Isi email selalu diturunkan dari blok, supaya yang disimpan sama dengan yang tampil di editor. */
  function changeBlocks(next: (prev: { id: number; block: EmailBlock }[]) => { id: number; block: EmailBlock }[]) {
    setEmailBlocks(prev => {
      const result = next(prev)
      setBody(serializeEmailBlocks(result.map(b => b.block)))
      return result
    })
  }
  /** Teks lama (duplikat, atau pindah dari channel lain) diurai jadi blok. */
  function loadBlocks(text: string) {
    const parsed = parseEmailBlocks(text)
    changeBlocks(() => (parsed.length ? parsed : [{ type: 'text', text: '' } as EmailBlock]).map(withId))
  }
  const addEmailBlock = (type: Exclude<EmailBlock['type'], 'image'>) => changeBlocks(prev => [...prev, withId(
    type === 'list' ? { type, items: [''] } : type === 'button' ? { type, label: '', url: '' } : { type, text: '' })])
  const updateEmailBlock = (id: number, block: EmailBlock) => changeBlocks(prev => prev.map(b => (b.id === id ? { id, block } : b)))
  const removeEmailBlock = (id: number) => changeBlocks(prev => prev.filter(b => b.id !== id))
  const moveEmailBlock = (id: number, dir: -1 | 1) => changeBlocks(prev => {
    const i = prev.findIndex(b => b.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= prev.length) return prev
    const next = [...prev]
    ;[next[i], next[j]] = [next[j], next[i]]
    return next
  })

  // Prefill from ?duplicate=<id>[&mode=exclude_failed|only_failed|all].
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const id = params.get('duplicate')
    if (!id) return
    const wantMode = params.get('mode') as DuplicateMode | null
    setLoadingDuplicate(true)
    fetch(`/api/admin/blast?action=duplicate_source&id=${encodeURIComponent(id)}`)
      .then(async res => {
        const d = await res.json()
        if (!res.ok) { toast.error(d.error ?? 'Batch sumber tidak ditemukan'); return }
        const src = d.blast as { id: string; channel: Channel; batchName: string; title: string; body: string; fromAddress: string | null; targetType: string; targetUsernames: string[] | null }
        setChannel(src.channel)
        setBatchName(`${src.batchName} (salinan)`.slice(0, 80))
        setTitle(src.title ?? '')
        if (src.channel === 'email') loadBlocks(src.body)
        else setBody(src.body)
        if (src.channel === 'email') setFromAddress(src.fromAddress === 'marketing' ? 'marketing' : 'support')
        if (src.channel === 'push') {
          const p = d.blast as { titleEn?: string; bodyEn?: string; imageUrl?: string | null; iconUrl?: string | null; linkType?: LinkType; linkValue?: string | null; delivery?: 'push' | 'silent' }
          setTitleEn(p.titleEn ?? ''); setBodyEn(p.bodyEn ?? ''); setBannerUrl(p.imageUrl ?? null)
          setIconUrl(p.iconUrl ?? null); setIconMode(p.iconUrl ? 'custom' : 'default')
          setLinkType(p.linkType ?? 'detail')
          if (p.linkType === 'screen' && p.linkValue) setScreenKey(p.linkValue)
          if (p.linkType === 'url') setLinkUrl(p.linkValue ?? '')
          setDelivery(p.delivery === 'silent' ? 'silent' : 'push')
        }
        const a = d.audience as { hasRecipients: boolean; all: number; excludeFailed: number; onlyFailed: number }
        if (a.hasRecipients) {
          const counts: Record<DuplicateMode, number> = { all: a.all, exclude_failed: a.excludeFailed, only_failed: a.onlyFailed }
          const mode: DuplicateMode = wantMode && counts[wantMode] > 0 ? wantMode : (a.onlyFailed > 0 && a.excludeFailed > 0 ? 'exclude_failed' : 'all')
          setDuplicate({ id: src.id, name: src.batchName, channel: src.channel, counts, mode })
        } else if (src.targetType === 'specific' && src.targetUsernames?.length) {
          // Batch belum pernah terkirim (terjadwal/dibatalkan): salin target aslinya.
          setTargetType('specific')
          setUsernames(src.targetUsernames.map(v => ({ value: v, label: v })))
        } else if (src.targetType === 'list') {
          toast.message('Target batch sumber tidak bisa disalin, pilih target penerima lagi.')
        }
      })
      .catch(() => toast.error('Gagal memuat batch sumber'))
      .finally(() => setLoadingDuplicate(false))
  }, [])

  // Gambar bawaan Duplikat bisa saja > 1 MB (batas FCM): ambil ukurannya dari server.
  useEffect(() => {
    if (!bannerUrl || bannerBytes !== null) return
    let cancelled = false
    fetch(`/api/admin/blast?action=image_info&url=${encodeURIComponent(bannerUrl)}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (!cancelled && d?.bytes) setBannerBytes(d.bytes) })
      .catch(() => { /* ukuran tidak diketahui, server tetap memvalidasi saat kirim */ })
    return () => { cancelled = true }
  }, [bannerUrl, bannerBytes])

  // Whitelist Domain untuk validasi tautan web (server tetap mengecek ulang saat kirim).
  useEffect(() => {
    fetch('/api/admin/link-whitelist')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.domains) setWhitelist(d.domains) })
      .catch(() => { /* server tetap memvalidasi; fallback ke gizku.com saja */ })
  }, [])

  useEffect(() => {
    if (isEmail) return // email channel: input alamat langsung, tidak ada lookup server
    const q = usernameInput.trim()
    if (q.length < 2) { setSuggestions([]); return }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/blast?action=lookup_username&channel=${channel}&q=${encodeURIComponent(q)}`)
        const d = await res.json()
        const addedValues = usernames.map(u => u.value)
        if (res.ok) setSuggestions((d.suggestions ?? []).filter((s: { value: string }) => !addedValues.includes(s.value)))
      } catch {
        // pencarian username gagal — biarkan daftar saran kosong, tidak fatal
      }
    }, 250)
    return () => clearTimeout(t)
  }, [usernameInput, usernames, channel, isEmail])

  useEffect(() => {
    if (dupActive) {
      setEstimate({ targeted: dupCount, reachable: dupCount, platforms: { ios: 0, android: 0 } })
      return
    }
    const t = setTimeout(async () => {
      if (targetType === 'specific' && usernames.length === 0) {
        setEstimate({ targeted: 0, reachable: 0, platforms: { ios: 0, android: 0 } })
        return
      }
      try {
        const params = new URLSearchParams({ channel, target_type: targetType })
        if (targetType === 'specific') params.set('usernames', usernames.map(u => u.value).join(','))
        const res = await fetch(`/api/admin/blast?action=estimate&${params.toString()}`)
        const d = await res.json()
        if (res.ok) setEstimate(d)
      } catch {
        // estimasi gagal dimuat — biarkan nilai sebelumnya, tidak fatal
      }
    }, 300)
    return () => clearTimeout(t)
  }, [channel, targetType, usernames, dupActive, dupCount])

  function commitUsername(resolved: { value: string; label: string }) {
    if (usernames.some(u => u.value === resolved.value)) { setUsernameInput(''); return }
    if (usernames.length >= maxTargets) { toast.error(`Maksimum ${maxTargets} ${isEmail ? 'alamat email' : 'username'} per batch`); return }
    setUsernames(prev => [...prev, resolved])
    setUsernameInput('')
    setSuggestions([])
  }

  /** Klik dari daftar saran — value sudah pasti username app yang valid. */
  function addFromSuggestion(s: { value: string; label: string }) {
    commitUsername(s)
  }

  /**
   * Enter tanpa memilih saran. Untuk email: validasi format di client, tanpa
   * ke server (alamat boleh tidak terhubung ke akun manapun). Untuk push/
   * telegram: dicocokkan ke identitas channel yang dipilih di server.
   */
  async function addByRawInput(raw: string) {
    const clean = raw.trim().replace(/^@/, '')
    if (!clean) return

    if (isEmail) {
      const email = clean.toLowerCase()
      if (!EMAIL_RE.test(email)) { toast.error(`Alamat email tidak valid: ${clean}`); return }
      commitUsername({ value: email, label: email })
      return
    }

    setResolving(true)
    try {
      const res = await fetch(`/api/admin/blast?action=resolve_username&channel=${channel}&value=${encodeURIComponent(clean)}`)
      const d = await res.json()
      if (res.ok) commitUsername(d)
      else toast.error(d.error)
    } catch {
      toast.error('Gagal memeriksa username, coba lagi')
    } finally {
      setResolving(false)
    }
  }

  function removeUsername(value: string) {
    setUsernames(prev => prev.filter(x => x.value !== value))
  }

  function insertAtCursor(text: string) {
    const el = bodyRef.current
    const start = el?.selectionStart ?? body.length
    const end = el?.selectionEnd ?? body.length
    const next = (body.slice(0, start) + text + body.slice(end)).slice(0, bodyMax)
    setBody(next)
    requestAnimationFrame(() => {
      if (!el) return
      const pos = Math.min(start + text.length, bodyMax)
      el.focus()
      el.setSelectionRange(pos, pos)
    })
  }

  /** `replaceId`: blok gambar email yang gambarnya diganti; null = blok baru. */
  async function handleImageFile(file: File, replaceId: number | null = null) {
    if (!imageTypes.includes(file.type)) {
      toast.error(`Format tidak didukung: ${file.type || 'tidak diketahui'}. Gunakan ${isTelegram ? 'JPEG, PNG, atau WebP' : 'JPEG, PNG, WebP, atau GIF'}.`)
      return
    }
    if (isTelegram && telegramImageCount >= TELEGRAM_MAX_IMAGES) {
      toast.error(`Maksimal ${TELEGRAM_MAX_IMAGES} gambar per pesan Telegram`)
      return
    }
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
      toast.error(`Ukuran gambar terlalu besar (${(file.size / 1024 / 1024).toFixed(1)} MB). Maksimal ${MAX_IMAGE_MB} MB.`)
      return
    }
    setUploadingImage(true)
    try {
      const url = await uploadBlastImage(file)
      if (!url) return
      if (!isEmail) insertAtCursor(`\n${buildImageLine(url)}\n`)
      else if (replaceId === null) changeBlocks(prev => [...prev, withId({ type: 'image', src: url, alt: '', href: null })])
      else changeBlocks(prev => prev.map(b => (b.id === replaceId && b.block.type === 'image' ? { id: b.id, block: { ...b.block, src: url } } : b)))
    } catch {
      toast.error('Gagal upload gambar, coba lagi')
    } finally {
      setUploadingImage(false)
    }
  }

  async function uploadBlastImage(file: File): Promise<string | null> {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/admin/blast/upload-image', { method: 'POST', body: fd })
    const d = await res.json()
    if (!res.ok) { toast.error(d.error ?? 'Upload gambar gagal'); return null }
    return d.url as string
  }

  async function handleBannerFile(file: File) {
    if (!TELEGRAM_IMAGE_TYPES.includes(file.type)) { toast.error('Gunakan gambar JPEG, PNG, atau WebP.'); return }
    if (file.size > BANNER_INPUT_MAX_MB * 1024 * 1024) { toast.error(`Ukuran gambar terlalu besar (${fmtMB(file.size)}). Maksimal ${BANNER_INPUT_MAX_MB} MB.`); return }
    setUploadingBanner(true)
    try {
      // FCM hanya menampilkan gambar ≤ 1 MB: resize 2:1 + kompres JPEG di browser sebelum upload.
      const compact = await compressBanner(file)
      const url = await uploadBlastImage(compact)
      if (url) {
        setBannerUrl(url); setBannerBytes(compact.size)
        toast.success(`Gambar dikompres ${fmtMB(file.size)} → ${fmtMB(compact.size)}`)
      }
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Gagal upload gambar, coba lagi') }
    finally { setUploadingBanner(false) }
  }

  async function handleIconFile(file: File) {
    if (file.type !== 'image/png') { toast.error('Ikon harus berformat PNG.'); return }
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) { toast.error(`Ukuran ikon terlalu besar. Maksimal ${MAX_IMAGE_MB} MB.`); return }
    const dims = await new Promise<{ w: number; h: number } | null>(resolve => {
      const img = new window.Image()
      const objUrl = URL.createObjectURL(file)
      img.onload = () => { resolve({ w: img.naturalWidth, h: img.naturalHeight }); URL.revokeObjectURL(objUrl) }
      img.onerror = () => { resolve(null); URL.revokeObjectURL(objUrl) }
      img.src = objUrl
    })
    if (!dims) { toast.error('File gambar tidak bisa dibaca.'); return }
    if (dims.w !== dims.h || dims.w < 128) { toast.error(`Ikon harus persegi dan minimal 128×128 px (file ini ${dims.w}×${dims.h}).`); return }
    setUploadingIcon(true)
    try { const url = await uploadBlastImage(file); if (url) setIconUrl(url) }
    catch { toast.error('Gagal upload ikon, coba lagi') }
    finally { setUploadingIcon(false) }
  }

  function resetForm() {
    setChannel('push'); setBatchName(''); setTitle(''); setBody(''); setEmailBlocks([]); setFromAddress('support')
    setTitleEn(''); setBodyEn(''); setLangTab('id'); setBannerUrl(null); setIconMode('default'); setIconUrl(null)
    setLinkType('detail'); setLinkUrl(''); setDelivery('push'); setBannerBytes(null)
    setTargetType('all'); setUsernames([]); setUsernameInput('')
    setSendMode('now'); setDate(''); setHour('')
    setDuplicate(null)
  }

  function changeChannel(next: Channel) {
    setChannel(next)
    if (next === 'email') loadBlocks(body)
    // Chip yang sudah dipilih dicari berdasarkan identitas channel sebelumnya
    // (username app, username Telegram, atau alamat email) — reset supaya
    // tidak ada chip dengan label yang jadi tidak relevan.
    setUsernames([])
  }

  const bannerTooLarge = isPush && !!bannerUrl && bannerBytes !== null && bannerBytes > BANNER_MAX_BYTES
  const urlCheck = linkType === 'url' ? checkWhitelistedUrl(linkUrl, whitelist ?? DEFAULT_WHITELIST) : null
  const enHalfFilled = isPush && (!!titleEn.trim() !== !!bodyEn.trim())
  const pushOk = !isPush || (
    (linkType !== 'url' || !!urlCheck?.ok)
    && (iconMode === 'default' || !!iconUrl)
    && !bannerTooLarge
    && !enHalfFilled
  )
  // Blok yang belum lengkap tidak boleh diam-diam hilang dari email.
  const emailOk = !isEmail || (body.length <= EMAIL_BODY_MAX && emailBlocks.every(b => !emailBlockError(b.block)))
  const canSubmit = batchName.trim() !== '' && body.trim() !== ''
    && emailOk
    && (channel === 'telegram' || title.trim() !== '')
    && pushOk
    && (dupActive ? dupCount > 0 : (targetType === 'all' || usernames.length > 0))
    && (sendMode === 'now' || (date !== '' && hour !== ''))

  const targetUnitLabel = isEmail ? 'email' : 'username'
  const targetCountLabel = dupActive
    ? `${dupCount} ${isEmail ? 'email' : 'penerima'}`
    : targetType === 'all' ? `~${estimate?.targeted ?? 0} user` : `${usernames.length} ${targetUnitLabel}`
  const actionVerb = sendMode === 'schedule' ? 'Jadwalkan Pengiriman' : 'Kirim Sekarang'
  const selectedSender = SENDER_OPTIONS.find(s => s.value === fromAddress)!

  const scheduledAtIso = useMemo(() => {
    if (sendMode === 'now' || !date || !hour) return null
    const iso = new Date(`${date}T${hour}:00:00+07:00`)
    return isNaN(iso.getTime()) ? null : iso.toISOString()
  }, [sendMode, date, hour])

  async function submit() {
    setSubmitting(true)
    try {
      const res = await fetch('/api/admin/blast?action=create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          batchName: batchName.trim(),
          title: channel === 'telegram' ? undefined : title.trim(),
          body: body.trim(),
          fromAddress: isEmail ? fromAddress : undefined,
          ...(isPush ? {
            titleEn: titleEn.trim(), bodyEn: bodyEn.trim(),
            imageUrl: bannerUrl, iconUrl: iconMode === 'custom' ? iconUrl : null,
            linkType, linkValue: linkType === 'screen' ? screenKey : linkType === 'url' ? linkUrl.trim() : null,
            delivery,
          } : {}),
          targetType: dupActive ? 'list' : targetType,
          targetUsernames: !dupActive && targetType === 'specific' ? usernames.map(u => u.value) : undefined,
          duplicateFrom: dupActive && duplicate ? { id: duplicate.id, mode: duplicate.mode } : undefined,
          scheduledAt: scheduledAtIso,
        }),
      })
      const d = await res.json()
      if (res.ok) {
        toast.success(sendMode === 'now' ? 'Blast sedang dikirim' : 'Blast dijadwalkan')
        setShowConfirm(false)
        router.push('/admin/blast')
        return
      }
      toast.error(d.error)
    } catch {
      toast.error('Gagal mengirim permintaan. Periksa koneksi lalu coba lagi.')
    } finally {
      setSubmitting(false)
    }
  }

  return {
    channel, changeChannel, batchName, setBatchName, title, setTitle, body, setBody, fromAddress, setFromAddress, selectedSender,
    titleEn, setTitleEn, bodyEn, setBodyEn, langTab, setLangTab, previewLang, setPreviewLang,
    bannerUrl, setBannerUrl, bannerBytes, setBannerBytes, bannerTooLarge, uploadingBanner, bannerInputRef, handleBannerFile,
    iconMode, setIconMode, iconUrl, uploadingIcon, iconInputRef, handleIconFile,
    linkType, setLinkType, screenKey, setScreenKey, linkUrl, setLinkUrl, urlCheck, enHalfFilled, delivery, setDelivery,
    targetType, setTargetType, usernames, usernameInput, setUsernameInput, suggestions, resolving, addFromSuggestion, addByRawInput, removeUsername, maxTargets,
    sendMode, setSendMode, date, setDate, hour, setHour, estimate,
    showConfirm, setShowConfirm, submitting, submit,
    uploadingImage, imageInputRef, imageTypes, handleImageFile, telegramImageCount,
    emailBlocks, emailOk, addEmailBlock, updateEmailBlock, removeEmailBlock, moveEmailBlock,
    duplicate, setDuplicate, loadingDuplicate, dupActive, dupCount,
    bodyRef, bodyMax, isEmail, isPush, isTelegram, canSubmit, targetUnitLabel, targetCountLabel, resetForm,
  }
}

export type BlastForm = ReturnType<typeof useBlastForm>
