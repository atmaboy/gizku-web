/* Hanya dipakai landing. */
import { Plus_Jakarta_Sans, Unbounded } from 'next/font/google'

const display = Unbounded({ subsets: ['latin'], weight: ['700', '800'], variable: '--lp-display', display: 'swap' })
const body = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['500', '600', '700', '800'], variable: '--lp-body', display: 'swap' })

export const landingFonts = `${display.variable} ${body.variable}`
