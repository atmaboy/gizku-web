'use client'
import { createContext, useContext, useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Search, X } from 'lucide-react'
import { Input, LoadingPanel } from '@/components/admin/ui'
import { SEARCH_MIN } from '@/lib/userSearch'

type Ctx = { term: string; pending: boolean; value: string; setValue: (v: string) => void }
const SearchCtx = createContext<Ctx | null>(null)
const useSearch = () => useContext(SearchCtx)!

/** Menyimpan isi kotak cari dan memindahkan halaman ke `?q=` setelah berhenti mengetik. */
export function UserSearchProvider({ term, pageSize, children }: { term: string; pageSize: number; children: React.ReactNode }) {
  const router = useRouter()
  const [value, setValue] = useState(term)
  const [pending, start] = useTransition()
  const sent = useRef(term)

  // `?q=` berubah dari luar (tombol Hapus pencarian, tombol kembali): samakan isi kotak.
  useEffect(() => {
    if (term === sent.current) return
    sent.current = term
    setValue(term)
  }, [term])

  useEffect(() => {
    const next = value.trim().length >= SEARCH_MIN ? value.trim() : ''
    if (next === sent.current) return
    const t = setTimeout(() => {
      sent.current = next
      const p = new URLSearchParams({ pageSize: String(pageSize) })
      if (next) p.set('q', next)
      start(() => router.replace(`/admin/users?${p}`, { scroll: false }))
    }, 350)
    return () => clearTimeout(t)
  }, [value, pageSize, router])

  return <SearchCtx.Provider value={{ term, pending, value, setValue }}>{children}</SearchCtx.Provider>
}

export function UserSearchInput({ className }: { className?: string }) {
  const { value, setValue } = useSearch()
  return (
    <div role="search" className={`relative ${className ?? ''}`}>
      <Search size={15} aria-hidden className="absolute left-2.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
      <Input
        value={value}
        onChange={e => setValue(e.target.value)}
        aria-label="Cari username atau email, minimal 2 huruf"
        placeholder="Cari username atau email"
        maxLength={100}
        enterKeyHint="search"
        className="pl-8 pr-9 min-h-8 py-1 text-sm max-lg:min-h-11 max-lg:text-md w-full"
      />
      {value && (
        <button type="button" onClick={() => setValue('')} aria-label="Hapus pencarian" className="absolute right-0 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-secondary rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
          <X size={15} aria-hidden />
        </button>
      )}
    </div>
  )
}

export function UserSearchResults({ children }: { children: React.ReactNode }) {
  const { pending, value } = useSearch()
  return pending ? <LoadingPanel label={value.trim() ? `Mencari "${value.trim()}"...` : 'Memuat daftar user...'} /> : <>{children}</>
}

export function ClearSearchButton({ children }: { children: (clear: () => void) => React.ReactNode }) {
  const { setValue } = useSearch()
  return <>{children(() => setValue(''))}</>
}
