// Kerangka semua email Gizku 2.0. Tabel dan inline style supaya aman di Gmail, Outlook, dan Apple Mail.
// Warna ditulis langsung karena email tidak bisa memakai token CSS. Nilainya sama dengan app/globals.css.

export type EmailLang = 'id' | 'en'

const FONT = "Inter, -apple-system, 'Segoe UI', Roboto, Arial, Helvetica, sans-serif"
export const SUPPORT_ADDRESS = 'support@gizku.com'

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

/** Gambar logo di-cache Gmail/Outlook per URL. Ganti nama file kalau gambarnya berubah. */
function logoUrl(): string {
  return `${(process.env.NEXT_PUBLIC_APP_URL ?? 'https://gizku.com').replace(/\/$/, '')}/gizku-logo-email-v2.png`
}

export type EmailLayout = {
  lang: EmailLang
  subject: string
  /** Potongan teks yang tampil di daftar inbox, setelah subjek. */
  preheader: string
  /** Nama di sebelah logo. */
  brand?: string
  /** Tanpa heading, area hijau tidak ditampilkan. */
  heading?: string
  /** Kalimat pembuka di area hijau. Teks biasa, di-escape di sini. */
  lead?: string
  button?: { label: string; url: string }
  /** Label oranye di atas judul, khusus Premium. */
  tag?: string
  /** Baris <tr> yang sudah aman, di antara area hijau dan body. Dipakai blok email blast. */
  rows?: string
  /** HTML yang sudah aman, isi area putih. */
  body: string
  /** HTML yang sudah aman, keterangan di bawah kartu. */
  footer?: string
}

export const text = (html: string, last = false) =>
  `<p class="t1" style="margin:0 0 ${last ? 0 : 14}px 0; font-family:${FONT}; font-size:16px; line-height:25px; color:#1b1f1b;">${html}</p>`

export const note = (html: string, last = false) =>
  `<p class="t2" style="margin:0 0 ${last ? 0 : 14}px 0; font-family:${FONT}; font-size:14px; line-height:21px; color:#5a605a;">${html}</p>`

export const link = (url: string, label: string, breakAll = false) =>
  `<a href="${escapeHtml(url)}" class="lk" style="color:#1a5fb8; text-decoration:underline;${breakAll ? ' word-break:break-all;' : ''}">${escapeHtml(label)}</a>`

export const divider = () =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="ln" style="padding:6px 0 0 0; border-bottom:1px solid #e3e6e1; font-size:1px; line-height:1px;">&nbsp;</td></tr><tr><td style="height:20px; font-size:1px; line-height:1px;">&nbsp;</td></tr></table>`

/** Tautan cadangan kalau tombol tidak bisa dibuka. */
export const fallbackLink = (lang: EmailLang, url: string) =>
  note(`${lang === 'en' ? 'Button not working? Open this link:' : 'Tombolnya tidak bisa dibuka? Pakai link ini:'}<br>${link(url, url, true)}`)

export function renderEmail(e: EmailLayout): string {
  const brand = e.brand ?? 'Gizku'
  const footer = e.footer ?? (e.lang === 'en'
    ? `Need help? Write to ${link(`mailto:${SUPPORT_ADDRESS}`, SUPPORT_ADDRESS)}`
    : `Butuh bantuan? Tulis ke ${link(`mailto:${SUPPORT_ADDRESS}`, SUPPORT_ADDRESS)}`)

  return `<!DOCTYPE html>
<html lang="${e.lang}" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(e.subject)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
  body { margin:0; padding:0; width:100% !important; }
  table { border-collapse:separate; }
  img { border:0; outline:none; text-decoration:none; }
  @media (max-width:480px) {
    .px { padding-left:24px !important; padding-right:24px !important; }
    .h1 { font-size:27px !important; line-height:33px !important; }
  }
  @media (prefers-color-scheme: dark) {
    .pg { background-color:#121512 !important; }
    .cd { background-color:#1d211d !important; border-color:#333a33 !important; }
    .t1 { color:#f5f6f4 !important; }
    .t2 { color:#b9bfb8 !important; }
    .lk { color:#8cc0ff !important; }
    .gr { color:#7fd3a0 !important; }
    .ln { border-color:#333a33 !important; }
  }
</style>
</head>
<body class="pg" style="margin:0; padding:0; background-color:#f5f6f4;">
<div style="display:none; max-height:0; max-width:0; overflow:hidden; opacity:0; font-size:1px; line-height:1px; color:#f5f6f4; mso-hide:all;">${escapeHtml(e.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="pg" style="background-color:#f5f6f4;">
<tr><td align="center" style="padding:28px 14px;">
<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="cd" style="width:100%; max-width:560px; background-color:#ffffff; border:1px solid #e3e6e1; border-radius:22px;">
${e.heading ? `<tr><td bgcolor="#147a3d" class="px" style="background-color:#147a3d; border-radius:21px 21px 0 0; padding:26px 36px 32px 36px;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
    <td valign="middle" style="width:40px;"><img src="${logoUrl()}" width="40" height="40" alt="" style="display:block; width:40px; height:40px;"></td>
    <td valign="middle" style="padding-left:10px; font-family:${FONT}; font-size:19px; line-height:24px; font-weight:700; color:#ffffff;">${escapeHtml(brand)}</td>
  </tr></table>
  ${e.tag ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:26px;"><tr><td bgcolor="#ff9a3c" style="background-color:#ff9a3c; border-radius:99px; padding:5px 14px; font-family:${FONT}; font-size:13px; line-height:18px; font-weight:700; color:#2e1500;">${escapeHtml(e.tag)}</td></tr></table>` : ''}
  <h1 class="h1" style="margin:${e.tag ? 14 : 26}px 0 0 0; font-family:${FONT}; font-size:32px; line-height:39px; font-weight:700; letter-spacing:-0.6px; color:#ffffff;">${escapeHtml(e.heading)}</h1>
  ${e.lead ? `<p style="margin:10px 0 0 0; font-family:${FONT}; font-size:16px; line-height:25px; color:#e6f7ec;">${escapeHtml(e.lead)}</p>` : ''}
  ${e.button ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;"><tr><td align="center" bgcolor="#ffe45c" style="background-color:#ffe45c; border-radius:14px;"><a href="${escapeHtml(e.button.url)}" style="display:block; padding:15px 28px; font-family:${FONT}; font-size:16px; line-height:20px; font-weight:700; color:#1b1f1b; text-decoration:none; border-radius:14px;">${escapeHtml(e.button.label)}</a></td></tr></table>` : ''}
</td></tr>` : ''}
${e.rows ? `<tr><td class="gap" style="height:${e.heading ? 14 : 0}px; font-size:1px; line-height:1px;"></td></tr>
${e.rows}` : ''}
<tr><td class="px" style="padding:${e.rows ? 14 : 28}px 36px 30px 36px;">
${e.body}
</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; max-width:560px;">
<tr><td align="center" class="px" style="padding:22px 36px 6px 36px;">${note(footer, true)}</td></tr>
<tr><td align="center" class="px" style="padding:0 36px 8px 36px;">${note(`© ${new Date().getFullYear()} Gizku`, true)}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`
}
