'use client'
import { createContext, useContext } from 'react'
import { useBlastForm, type BlastForm } from './useBlastForm'

const Ctx = createContext<BlastForm | null>(null)

/** Satu state form untuk halaman Buat blast dan editor blok, jadi pindah halaman tidak menghapus isian. */
export function BlastFormProvider({ children }: { children: React.ReactNode }) {
  return <Ctx.Provider value={useBlastForm()}>{children}</Ctx.Provider>
}

export function useBlast(): BlastForm {
  const f = useContext(Ctx)
  if (!f) throw new Error('useBlast harus di dalam BlastFormProvider')
  return f
}
