/**
 * Ikon Gizku gaya B (solid flat), sama dengan gizku-mobile (data: lib/icons/gizku-icons.ts).
 * Export lama dipertahankan supaya call site tetap jalan; `strokeWidth` diterima tapi diabaikan.
 */
import { GizkuIcon, type GizkuIconName } from '@/components/GizkuIcon'

type IconProps = { size?: number; color?: string; strokeWidth?: number; className?: string; title?: string }

/** Komponen ikon dengan default `size` dari set lama. */
function icon(name: GizkuIconName, defaultSize: number) {
  function Icon(p: IconProps) {
    const rest = { ...p }
    delete rest.strokeWidth
    return <GizkuIcon name={name} size={defaultSize} {...rest} />
  }
  Icon.displayName = `GizkuIcon(${name})`
  return Icon
}

export const IconCamera = icon('kamera', 18)
export const IconGallery = icon('galeri', 18)
export const IconSearch = icon('cari', 17)
export const IconEdit = icon('edit', 17)
export const IconTrash = icon('hapus', 15)
export const IconCheck = icon('cek', 16)
export const IconInfo = icon('info', 15)
export const IconEye = icon('lihat', 18)
export const IconEyeOff = icon('sembunyi', 18)
export const IconArrowLeft = icon('kembali', 16)
export const IconLock = icon('kunci', 36)
export const IconMail = icon('email', 14)
export const IconReport = icon('laporan', 16)
export const IconLogout = icon('keluar', 16)
export const IconSettings = icon('pengaturan', 16)
export const IconCalendar = icon('kalender', 14)
export const IconChevronRight = icon('chevron-kanan', 14)
export const IconChevronDown = icon('chevron-bawah', 12)
export const IconClose = icon('tutup', 14)
export const IconLink = icon('tautan', 16)
export const IconUnlink = icon('putus-tautan', 15)
export const IconCopy = icon('salin', 15)
export const IconShield = icon('perisai', 13)
export const IconHistory = icon('riwayat', 20)
export const IconProgress = icon('progres', 20)
export const IconTrendingUp = icon('tren-naik', 16)
export const IconSend = icon('kirim', 16)
export const IconPerson = icon('profil', 18)
export const IconWrench = icon('perbaikan', 24)
export const IconAlertCircle = icon('galat', 24)
export const IconMeal = icon('makanan', 18)
export const IconLightbulb = icon('tips', 16)
export const IconGauge = icon('analisa', 16)
export const IconBank = icon('bank', 16)
export const IconClock = icon('jam', 16)
export const IconUpload = icon('unggah', 20)
export const IconGlobe = icon('bahasa', 16)

// Logo resmi pihak ketiga: tidak diganti.
export const IconTelegram = ({ size = 20, color = 'currentColor', className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} className={className}>
    <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221l-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.447 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.12L7.446 13.28l-2.95-.924c-.64-.203-.657-.64.136-.954l11.57-4.461c.537-.194 1.006.131.692.28z" />
  </svg>
)
