/** Beri tahu pemilik lewat Telegram setiap login admin berhasil. Diam kalau env-nya belum diisi. */
export function notifyAdminLogin(ip: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const chatId = process.env.ADMIN_TELEGRAM_CHAT_ID
  if (!token || !chatId) return
  const env = process.env.NEXT_PUBLIC_APP_ENV ?? 'local'
  fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: `Login backoffice Gizku (${env}) dari IP ${ip}` }),
  }).catch(e => console.error('[admin] gagal mengirim notifikasi login', e))
}
