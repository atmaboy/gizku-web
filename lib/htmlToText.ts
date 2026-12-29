/** Versi teks biasa dari email HTML buatan kita sendiri (lib/emailTemplates), bukan pengurai HTML umum. */
export function htmlToText(html: string): string {
  return html
    .replace(/<head[\s\S]*?<\/head>|<!--[\s\S]*?-->|<div style="display:none;[\s\S]*?<\/div>/gi, '')
    .replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, label: string) => {
      const text = label.replace(/<img\b[^>]*alt="([^"]*)"[^>]*>/gi, '$1').replace(/<[^>]+>/g, '').trim()
      const url = href.replace(/^mailto:/, '')
      return !text || text === url ? url : `${text}: ${url}`
    })
    .replace(/<img\b[^>]*alt="([^"]*)"[^>]*>/gi, '$1')
    .replace(/<br\s*\/?>|<\/(p|h1|h2|tr|table)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&#10003;/g, '✓').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
