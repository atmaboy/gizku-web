'use client'
import { useMemo, useState } from 'react'
import { buildBlastEmailHtml } from '@/lib/emailTemplates/blast'
import type { BlastSenderKey } from '@/lib/email'
import type { EmailBlock } from '@/lib/blastEmailBlocks'

/** Pratinjau memakai template yang sama persis dengan email yang dikirim (mode terang). */
export default function EmailPreview({ subject, body, sender, blocks }: {
  subject: string; body: string; sender: BlastSenderKey
  /** Dari editor blok; tanpa ini dirender dari body (blast lama). */
  blocks?: EmailBlock[] | null
}) {
  const [height, setHeight] = useState(420)
  const html = useMemo(() => buildBlastEmailHtml({ subject: subject || 'Subjek email', bodyText: body || 'Isi email akan tampil di sini seperti yang dilihat penerima.', sender, blocks })
    .replace('@media (prefers-color-scheme: dark)', '@media not all')
    .replace('<head>', '<head><base target="_blank">')
    .replace('padding:28px 14px;', 'padding:0;'), [subject, body, sender, blocks])

  return (
    <iframe
      title="Pratinjau email"
      srcDoc={html}
      // Tanpa allow-scripts. allow-same-origin hanya untuk mengukur tinggi isi.
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      onLoad={e => {
        const doc = e.currentTarget.contentDocument
        if (!doc) return
        const measure = () => setHeight(doc.body.scrollHeight)
        measure()
        doc.querySelectorAll('img').forEach(img => img.addEventListener('load', measure))
      }}
      style={{ height }}
      className="block w-full border-0 rounded-md bg-page"
    />
  )
}
