'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import BlockEditor from '@/components/admin/blast/editor/BlockEditor'
import { useBlast } from '@/components/admin/blast/compose/BlastFormContext'

export default function EmailEditorPage() {
  const f = useBlast()
  const router = useRouter()
  const ready = f.channel === 'email'

  // Dibuka langsung atau dimuat ulang: isian form sudah tidak ada, kembali ke form.
  useEffect(() => { if (!ready) router.replace('/admin/blast/new') }, [ready, router])
  if (!ready) return null

  return <BlockEditor mode="email" initial={f.emailBlocks} sender={f.selectedSender} onSave={blocks => { f.setEmailBlocks(blocks); router.back() }} whitelist={f.whitelistEntries} onClose={() => router.back()} />
}
