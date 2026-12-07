import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ImageUp, ScanLine } from 'lucide-react'
import { api } from '../lib/api'
import { Empty, Spinner } from '../components/ui'
import { toastErr } from '../store/toast'

export function Scan() {
  const nav = useNavigate()
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const read = async (f: File) => {
    setBusy(true); setErr('')
    const fd = new FormData(); fd.append('file', f)
    try { const r = await api<{ shareId: string }>('/api/scan/wavecode', { form: fd }); nav(`/p/${r.shareId}`) } catch (e: any) { setErr(e.message); toastErr(e) } finally { setBusy(false) }
  }
  return (
    <div className="px-4 md:px-8 py-6 max-w-2xl flex flex-col gap-6">
      <div><h1 className="text-3xl md:text-4xl font-extrabold">Scan a Code</h1><p className="text-mist-400 mt-1">Open a playlist from a Frequencies Wave Code. For QR codes, just use your phone's camera.</p></div>
      <div className="card p-8 flex flex-col items-center text-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center"><ScanLine className="w-8 h-8" /></div>
        <p className="text-mist-300">Choose the Wave Code image, or take a photo of it straight on.</p>
        <button className="btn-primary" disabled={busy} onClick={() => ref.current?.click()}>{busy ? <Spinner className="w-5 h-5 !text-ink-950" /> : <><ImageUp className="w-5 h-5" />Choose image</>}</button>
        <input ref={ref} type="file" accept="image/*" capture="environment" hidden onChange={e => { e.target.files?.[0] && read(e.target.files[0]); e.target.value = '' }} />
        {err && <p className="text-red-400 text-sm">{err}</p>}
      </div>
    </div>
  )
}

export function NotFound() {
  const nav = useNavigate()
  return <div className="p-8"><Empty title="Page not found" text="That page doesn't exist or has moved." action={<button className="btn-primary" onClick={() => nav('/')}>Go home</button>} /></div>
}
