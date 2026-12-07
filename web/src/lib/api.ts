import { API_BASE } from './config'

const TOKEN_KEY = 'freq.token'
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string | null) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY)),
}

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

type Opts = { method?: string; body?: any; form?: FormData; signal?: AbortSignal; raw?: boolean }

export async function api<T = any>(path: string, o: Opts = {}): Promise<T> {
  const headers: Record<string, string> = {}
  const t = tokenStore.get()
  if (t) headers.Authorization = `Bearer ${t}`
  let body: BodyInit | undefined
  if (o.form) body = o.form
  else if (o.body !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(o.body) }
  let res: Response
  try {
    res = await fetch(API_BASE + path, { method: o.method || (body ? 'POST' : 'GET'), headers, body, signal: o.signal })
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e
    throw new ApiError(0, navigator.onLine ? "Can't reach Frequencies right now" : "You're offline")
  }
  if (!res.ok) {
    let msg = res.statusText
    try { const j = await res.json(); msg = typeof j.detail === 'string' ? j.detail : Array.isArray(j.detail) ? j.detail.map((d: any) => d.msg).join(', ') : msg } catch { /* ignore */ }
    if (res.status === 401 && t && !path.startsWith('/api/auth/login')) window.dispatchEvent(new Event('freq:unauthorized'))
    throw new ApiError(res.status, msg)
  }
  if (o.raw) return res as any
  const ct = res.headers.get('content-type') || ''
  return (ct.includes('json') ? res.json() : res.text()) as Promise<T>
}

export const mediaUrl = (path: string) => {
  const t = tokenStore.get()
  return `${API_BASE}${path}${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(t || '')}`
}
export const absUrl = (p?: string | null) => (!p ? p : p.startsWith('/') ? API_BASE + p : p)

/** Upload with progress (fetch has no upload progress). */
export function uploadWithProgress<T>(path: string, form: FormData, onProgress: (p: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest()
    x.open('POST', API_BASE + path)
    const t = tokenStore.get()
    if (t) x.setRequestHeader('Authorization', `Bearer ${t}`)
    x.upload.onprogress = e => e.lengthComputable && onProgress(e.loaded / e.total)
    x.onload = () => {
      let j: any = null
      try { j = JSON.parse(x.responseText) } catch { /* */ }
      if (x.status >= 200 && x.status < 300) resolve(j)
      else reject(new ApiError(x.status, j?.detail || 'Upload failed'))
    }
    x.onerror = () => reject(new ApiError(0, 'Network error during upload'))
    x.send(form)
  })
}
