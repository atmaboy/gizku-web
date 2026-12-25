'use client'
/** Daftar "user tertentu": tempel username / email, maksimal 200 per platform. */
import { useState } from 'react'
import { toast } from 'sonner'
import { ChevronDown, Plus, Trash2, UserCheck, Users, X } from 'lucide-react'
import { SegmentedControl, Textarea } from '@/components/admin/ui'
import { MAX_UPDATE_USERS } from '@/lib/appUpdate'
import { cn } from '@/lib/utils'

/** Sama dengan batas per request di server (lib/appUpdate.server.ts). */
const CHUNK = 500
const SHOWN_BAD = 12

type Found = { id: string; username: string }
type Bad = { title: string; names: string[] }

async function resolve(terms: string[]): Promise<{ found: Found[]; notFound: string[] }> {
  const out = { found: [] as Found[], notFound: [] as string[] }
  for (let i = 0; i < terms.length; i += CHUNK) {
    const r = await fetch('/api/admin/app-update?action=resolve_users', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ terms: terms.slice(i, i + CHUNK) }),
    })
    if (!r.ok) throw new Error()
    const d = await r.json()
    out.found.push(...d.found); out.notFound.push(...d.notFound)
  }
  return out
}

export default function UserPicker({ audience, userIds, usernames, onAudience, onChange, onFound }: {
  audience: 'all' | 'some'
  userIds: string[]
  usernames: Record<string, string>
  onAudience: (v: 'all' | 'some') => void
  onChange: (update: (ids: string[]) => string[]) => void
  onFound: (found: Found[]) => void
}) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState<boolean | null>(null)
  const [bad, setBad] = useState<Bad[]>([])
  const [busy, setBusy] = useState(false)
  const count = userIds.length
  const full = count >= MAX_UPDATE_USERS
  const expanded = open ?? count === 0

  async function add() {
    const terms = [...new Set(text.toLowerCase().split(/[\s,;]+/).filter(Boolean))]
    if (!terms.length || busy) return
    setBusy(true)
    try {
      const { found, notFound } = await resolve(terms)
      const fresh = [...new Map(found.filter(u => !userIds.includes(u.id)).map(u => [u.id, u])).values()]
      const room = MAX_UPDATE_USERS - count
      const added = fresh.slice(0, room)
      const over = fresh.slice(room)
      onFound(added)
      onChange(ids => [...new Set([...ids, ...added.map(u => u.id)])].slice(0, MAX_UPDATE_USERS))
      setText(''); setOpen(true)
      setBad([
        ...(notFound.length ? [{ title: 'Tidak ditemukan', names: notFound }] : []),
        ...(over.length ? [{ title: `${over.length} tidak muat`, names: over.map(u => u.username) }] : []),
      ])
    } catch {
      toast.error('Gagal mencari user')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl size="sm" mobileGrid={false} ariaLabel="User update" value={audience} onChange={onAudience}
          options={[{ value: 'all', label: 'Semua', icon: Users }, { value: 'some', label: 'Tertentu', icon: UserCheck }]} />
        {audience === 'some' && (
          <button type="button" aria-expanded={expanded} aria-label={`Daftar user update, ${count} dari ${MAX_UPDATE_USERS}`} onClick={() => setOpen(!expanded)}
            className={cn('inline-flex items-center gap-1.5 min-h-8 max-lg:min-h-11 px-1 text-sm font-semibold tabular-nums rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600', full ? 'text-danger-text' : 'text-secondary')}>
            {count}/{MAX_UPDATE_USERS}<ChevronDown size={16} aria-hidden className={cn('transition-transform', expanded && 'rotate-180')} />
          </button>
        )}
      </div>

      {audience === 'some' && (expanded || bad.length > 0) && (
        <div className="mt-3.5">
          {expanded && !full && (
            <div className="flex gap-2 items-start">
              <Textarea aria-label="Tambah user update" rows={text.includes('\n') ? 4 : 1} value={text} onChange={e => setText(e.target.value)} placeholder="Tempel username / email" />
              <button type="button" aria-label="Tambah ke daftar update" title="Tambah" onClick={add} disabled={!text.trim() || busy}
                className="flex-none w-11 min-h-[38px] max-lg:min-h-11 rounded-sm border border-green-700 bg-surface text-green-700 flex items-center justify-center hover:bg-green-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
                <Plus size={18} aria-hidden />
              </button>
            </div>
          )}
          {bad.map(b => (
            <div key={b.title} role="status" className="mt-2.5 flex flex-wrap items-center gap-1.5 text-sm text-danger-text">
              <span className="font-semibold">{b.title}</span>
              {b.names.slice(0, SHOWN_BAD).map(n => <span key={n} className="px-2 py-1 rounded-sm border border-dashed border-danger-border break-all">{n}</span>)}
              {b.names.length > SHOWN_BAD && <span>+{b.names.length - SHOWN_BAD}</span>}
            </div>
          ))}
          {expanded && count > 0 && (
            <>
              <div tabIndex={0} role="region" aria-label="Daftar user update" className="mt-2.5 max-h-[148px] overflow-y-auto flex flex-wrap gap-1.5">
                {userIds.map(id => (
                  <span key={id} className="inline-flex items-center pl-2.5 rounded-sm bg-muted text-sm font-medium text-primary">
                    {usernames[id] ?? '…'}
                    <button type="button" aria-label={`Hapus ${usernames[id] ?? 'user'}`} onClick={() => onChange(ids => ids.filter(x => x !== id))}
                      className="size-8 max-lg:size-11 flex items-center justify-center rounded-sm text-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
                      <X size={14} aria-hidden />
                    </button>
                  </span>
                ))}
              </div>
              <button type="button" onClick={() => { onChange(() => []); setBad([]) }}
                className="mt-1 inline-flex items-center gap-1.5 min-h-8 max-lg:min-h-11 text-sm font-medium text-danger-text rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
                <Trash2 size={15} aria-hidden />Hapus semua
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
