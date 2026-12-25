'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import BlockEditor from '@/components/admin/blast/editor/BlockEditor'
import { useBlast } from '@/components/admin/blast/compose/BlastFormContext'

export default function PageEditorPage() {
  const f = useBlast()
  const router = useRouter()
  const ready = f.channel === 'push'

  // Dibuka langsung atau dimuat ulang: isian form sudah tidak ada, kembali ke form.
  useEffect(() => { if (!ready) router.replace('/admin/blast/new') }, [ready, router])
  if (!ready) return null

  return <BlockEditor mode="page" initial={f.pageBlocks} icon={f.iconMode === 'custom' ? f.iconUrl : null} onSave={blocks => { f.setPageBlocks(blocks); router.back() }} whitelist={f.whitelistEntries} onClose={() => router.back()} />
}
