export function buildPasswordResetEmailHtml(opts: { username: string; resetUrl: string; ttlMinutes: number }): string {
  const { username, resetUrl, ttlMinutes } = opts
  return `<!DOCTYPE html>
<html lang="id">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0; padding:32px 16px; background-color:#faf6ef; font-family:Arial, Helvetica, sans-serif;">
  <div style="max-width:520px; margin:0 auto; background-color:#ffffff; border:1px solid #e7dcc7; border-radius:16px; padding:32px; color:#6b5c4a; font-size:15px; line-height:1.6;">
    <p style="margin:0 0 16px; font-size:20px; font-weight:600; color:#241e19;">Atur ulang password Gizku</p>
    <p style="margin:0 0 16px;">Hai ${escapeHtml(username)}, kami menerima permintaan untuk mengatur ulang password akunmu.<br>
    <em>We received a request to reset your password.</em></p>
    <p style="margin:0 0 16px;"><a href="${resetUrl}" style="display:inline-block; padding:13px 28px; background-color:#3d7833; color:#ffffff; font-weight:600; text-decoration:none; border-radius:10px;">Buat password baru</a></p>
    <p style="margin:0 0 16px; font-size:13px;">Tautan ini berlaku ${ttlMinutes} menit dan hanya bisa dipakai sekali. Atau salin ke browser:<br>
    <a href="${resetUrl}" style="color:#305f29; word-break:break-all;">${resetUrl}</a></p>
    <p style="margin:0; font-size:13px; color:#8a7862;">Kalau kamu tidak memintanya, abaikan email ini; password kamu tidak berubah. Bantuan: support@gizku.com</p>
  </div>
</body>
</html>`
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}
