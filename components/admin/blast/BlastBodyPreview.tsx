'use client'
import { useState } from 'react'
import { splitTelegramBody } from '@/lib/blastContent'
import { cn } from '@/lib/utils'

/** Image with a shimmer until it has loaded. */
function PreviewImage({ src, className }: { src: string; className?: string }) {
  const [loaded, setLoaded] = useState(false)
  return (
    <span className={cn('relative block overflow-hidden', className)}>
      {!loaded && <span aria-hidden className="absolute inset-0 gizku-skeleton rounded-none" />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} className={cn('block max-w-full h-auto', !loaded && 'min-h-24')} />
    </span>
  )
}

/** Telegram bubble content: photo(s) on top, the rest as caption. */
export function TelegramBodyPreview({ text, dark = true, placeholder = 'Isi pesan chat Telegram akan tampil di sini seperti yang dilihat user.' }: { text: string; dark?: boolean; placeholder?: string }) {
  const { images, text: caption } = splitTelegramBody(text)
  return (
    <>
      {images.length > 0 && (
        <span className={cn('grid gap-0.5 -mx-3 -mt-2.5 mb-2 overflow-hidden rounded-t-lg', images.length > 1 && 'grid-cols-2')}>
          {images.map((im, i) => <PreviewImage key={i} src={im.src} />)}
        </span>
      )}
      <span className={cn('block whitespace-pre-wrap break-words', dark ? 'text-white' : 'text-ink-900')}>
        {caption || (images.length ? '' : placeholder)}
      </span>
    </>
  )
}
