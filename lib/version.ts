/** Bandingkan versi "x.y.z" sebagai angka per bagian; akhiran seperti "-beta" atau "+42" diabaikan. */
export function compareSemver(a: string, b: string): number {
  const parts = (v: string) => v.split(/[-+]/)[0].split('.').map(Number)
  const [pa, pb] = [parts(a), parts(b)]
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d
  }
  return 0
}
