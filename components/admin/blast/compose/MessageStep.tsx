'use client'
import { ImagePlus, Trash2 } from 'lucide-react'
import { Button, Input, SegmentedControl, Textarea } from '@/components/admin/ui'
import { cn } from '@/lib/utils'
import { fmtMB } from '@/lib/pushImage'
import { TELEGRAM_MAX_IMAGES } from '@/lib/blastContent'
import { BANNER_INPUT_MAX_MB, MAX_IMAGE_MB, PUSH_BODY_MAX, PUSH_TITLE_MAX, TELEGRAM_IMAGE_TYPES, type Lang } from './constants'
import ContentRow from './ContentRow'
import { Count, Row, Step } from './parts'
import type { BlastForm } from './useBlastForm'

export default function MessageStep({ f }: { f: BlastForm }) {
  const { isPush, isEmail, isTelegram, langTab } = f
  const en = isPush && langTab === 'en'
  const title = en ? f.titleEn : f.title
  const body = en ? f.bodyEn : f.body
  const titleMax = isEmail ? 150 : PUSH_TITLE_MAX
  const bodyMax = isPush ? PUSH_BODY_MAX : f.bodyMax
  const both = !!(f.title.trim() && f.body.trim() && f.titleEn.trim() && f.bodyEn.trim())
  const done = !!f.batchName.trim() && f.hasBody && (isTelegram || !!f.title.trim()) && f.emailOk && !f.enHalfFilled && !f.bannerTooLarge

  return (
    <Step n={2} title="Pesan" done={done}>
      {isPush && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <SegmentedControl<Lang> ariaLabel="Bahasa konten" mobileGrid={false} value={langTab} onChange={f.setLangTab}
            options={[{ value: 'id', label: 'Indonesia' }, { value: 'en', label: 'English' }]} />
          <p className={cn('text-sm', f.enHalfFilled ? 'text-danger-text' : 'text-secondary')}>
            {f.enHalfFilled ? 'Versi English harus mengisi judul dan isi, atau dikosongkan dua-duanya.'
              : both ? 'Dua bahasa siap' : 'English opsional. Kalau kosong, user English menerima versi Indonesia.'}
          </p>
        </div>
      )}

      {!isTelegram && (
        <Row label={isEmail ? 'Subjek' : 'Judul'} htmlFor="blast-title">
          <Input
            id="blast-title"
            value={title}
            onChange={e => (en ? f.setTitleEn : f.setTitle)(e.target.value.slice(0, titleMax))}
            placeholder={isEmail ? 'Contoh: Kabar baru dari Gizku' : en ? 'e.g. Had lunch yet?' : 'Contoh: Sudah catat makan siang?'}
          />
          <Count n={title.length} max={titleMax} />
        </Row>
      )}

      {isEmail ? (
        <ContentRow label="Isi email" createLabel="Buat isi email" href="/admin/blast/new/email" blocks={f.emailBlocks} state={f.emailState} />
      ) : (
      <Row label="Isi" htmlFor="blast-body">
        <Textarea
          id="blast-body"
          ref={f.bodyRef}
          value={body}
          onChange={e => (en ? f.setBodyEn : f.setBody)(e.target.value.slice(0, bodyMax))}
          rows={4}
          placeholder={en ? 'Write the message here...' : 'Tulis isi pesan di sini...'}
        />
        <Count n={body.length} max={bodyMax} />
      </Row>
      )}

      {isPush ? (
        <Row label="Gambar" info={<>JPEG/PNG/WebP, maks {BANNER_INPUT_MAX_MB}MB. Otomatis di-crop 2:1 dan dikompres ke bawah 1 MB (batas push Android). Hanya tampil di banner push, tidak di halaman Notifikasi.</>}>
          {f.bannerUrl ? (
            <div className="flex flex-wrap items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.bannerUrl} alt="Gambar banner push" className="w-24 aspect-[2/1] object-cover rounded-sm border border-border" />
              <Button variant="outline" size="sm" icon={ImagePlus} loading={f.uploadingBanner} onClick={() => f.bannerInputRef.current?.click()}>Ganti</Button>
              <Button variant="outline-danger" size="sm" icon={Trash2} onClick={() => { f.setBannerUrl(null); f.setBannerBytes(null) }}>Hapus</Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" icon={ImagePlus} loading={f.uploadingBanner} onClick={() => f.bannerInputRef.current?.click()}>
              {f.uploadingBanner ? 'Mengupload…' : 'Pilih gambar'}
            </Button>
          )}
          <input ref={f.bannerInputRef} type="file" accept={TELEGRAM_IMAGE_TYPES.join(',')} className="hidden"
            onChange={e => { const file = e.target.files?.[0]; if (file) f.handleBannerFile(file); e.target.value = '' }} />
          {f.bannerUrl && f.bannerBytes !== null && (
            <p className={cn('text-sm mt-1.5 leading-normal', f.bannerTooLarge ? 'text-danger-text font-medium' : 'text-secondary')}>
              Ukuran {fmtMB(f.bannerBytes)}{f.bannerTooLarge ? ', melebihi batas 1 MB untuk push Android. Klik Ganti dan pilih gambar yang sama; akan dikompres otomatis.' : ', aman untuk push Android.'}
            </p>
          )}
        </Row>
      ) : isTelegram && (
        <Row
          label="Gambar"
          info={<>JPEG/PNG/WebP, maks {MAX_IMAGE_MB}MB. Gambar dikirim sebagai foto (album kalau lebih dari satu), teksnya jadi caption.</>}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline" size="sm" icon={ImagePlus} loading={f.uploadingImage}
              disabled={f.uploadingImage || f.telegramImageCount >= TELEGRAM_MAX_IMAGES}
              onClick={() => f.imageInputRef.current?.click()}
            >
              {f.uploadingImage ? 'Mengupload…' : 'Sisipkan gambar'}
            </Button>
            <span className="text-sm text-secondary tabular-nums">{f.telegramImageCount}/{TELEGRAM_MAX_IMAGES} gambar</span>
          </div>
          <input ref={f.imageInputRef} type="file" accept={f.imageTypes.join(',')} className="hidden"
            onChange={e => { const file = e.target.files?.[0]; if (file) f.handleImageFile(file); e.target.value = '' }} />
        </Row>
      )}

      <Row label="Nama batch" htmlFor="blast-batch" info="Untuk mencari di riwayat batch. Tidak ditampilkan ke user.">
        <Input id="blast-batch" value={f.batchName} onChange={e => f.setBatchName(e.target.value.slice(0, 80))} placeholder="Contoh: Pengingat makan siang" />
      </Row>
    </Step>
  )
}
