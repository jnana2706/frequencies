import { Capacitor } from '@capacitor/core'
import { Share } from '@capacitor/share'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { api } from './api'

/** Share a link through the Android share sheet / Web Share API, else copy it. Returns what happened. */
export async function shareLink(title: string, url: string, text?: string): Promise<'shared' | 'copied' | 'cancelled'> {
  try {
    if (Capacitor.isNativePlatform()) { await Share.share({ title, text: text || title, url, dialogTitle: `Share ${title}` }); return 'shared' }
    if (navigator.share) { await navigator.share({ title, text: text || title, url }); return 'shared' }
  } catch (e: any) {
    if (e?.name === 'AbortError' || /cancel/i.test(String(e?.message))) return 'cancelled'
  }
  await copyText(url)
  return 'copied'
}

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text) } catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove()
  }
}

const b64 = (blob: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob) })

/** Download an API file. Web: browser download. Android: save to Documents and offer the share sheet. */
export async function downloadFile(path: string, filename: string): Promise<string> {
  const res: Response = await api(path, { raw: true })
  const blob = await res.blob()
  if (Capacitor.isNativePlatform()) {
    const data = await b64(blob)
    const saved = await Filesystem.writeFile({ path: `Frequencies/${filename}`, data, directory: Directory.Documents, recursive: true })
    try { await Share.share({ title: filename, url: saved.uri, dialogTitle: 'Save or send' }) } catch { /* user closed sheet */ }
    return `Saved to Documents/Frequencies/${filename}`
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return `Downloaded ${filename}`
}
