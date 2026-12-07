import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, FileAudio, Pencil, Play, Trash2, UploadCloud, X } from 'lucide-react'
import { api, uploadWithProgress } from '../lib/api'
import type { Track } from '../lib/types'
import { useAuth } from '../store/auth'
import { Empty, ErrorBox, Loading, Modal, Spinner } from '../components/ui'
import { NeedsAuth } from './Library'
import { fmtBytes, fmtTime } from '../lib/format'
import { toast, toastErr } from '../store/toast'
import { usePlayer } from '../store/player'
import { useUI } from '../store/ui'

type U = Track & { size: number; createdAt: string }
type Job = { id: number; file: File; progress: number; state: 'queued' | 'uploading' | 'done' | 'error'; error?: string }
const EXT = ['mp3', 'wav', 'flac', 'm4a', 'ogg', 'aac']

export default function UploadPage() {
  const user = useAuth(s => s.user)
  const [data, setData] = useState<{ items: U[]; usedBytes: number; quotaBytes: number; maxFileBytes: number } | null>(null)
  const [err, setErr] = useState<any>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [drag, setDrag] = useState(false)
  const [editing, setEditing] = useState<U | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const load = () => api<any>('/api/uploads').then(setData).catch(setErr)
  useEffect(() => { if (user) load() }, [user?.id])
  if (!user) return <NeedsAuth what="your uploads" />

  const addFiles = (files: FileList | File[]) => {
    const list = Array.from(files)
    const next: Job[] = list.map((f, i) => {
      const ext = f.name.split('.').pop()?.toLowerCase() || ''
      const bad = !EXT.includes(ext) ? `Unsupported format (.${ext}). Use ${EXT.join(', ').toUpperCase()}.` : data && f.size > data.maxFileBytes ? `Too large: max ${fmtBytes(data.maxFileBytes)}` : undefined
      return { id: Date.now() + i, file: f, progress: 0, state: bad ? 'error' : 'queued', error: bad }
    })
    setJobs(j => [...next, ...j])
    next.filter(j => j.state === 'queued').reduce((p, job) => p.then(() => run(job)), Promise.resolve())
  }
  const run = async (job: Job) => {
    const upd = (x: Partial<Job>) => setJobs(js => js.map(j => (j.id === job.id ? { ...j, ...x } : j)))
    upd({ state: 'uploading' })
    const fd = new FormData(); fd.append('file', job.file)
    try { await uploadWithProgress('/api/uploads', fd, p => upd({ progress: p })); upd({ state: 'done', progress: 1 }); load() }
    catch (e: any) { upd({ state: 'error', error: e.message }) }
  }
  const del = async (u: U) => { if (!confirm(`Delete “${u.title}”?`)) return; try { await api(`/api/uploads/${u.uploadId}`, { method: 'DELETE' }); toast('Upload deleted'); load() } catch (e) { toastErr(e) } }
  const pct = data ? Math.min(100, (data.usedBytes / data.quotaBytes) * 100) : 0

  return (
    <div className="px-4 md:px-8 py-6 flex flex-col gap-6">
      <div><h1 className="text-3xl md:text-4xl font-extrabold">Upload Music</h1><p className="text-mist-400 mt-1">Add your own recordings. Uploads are private to your account. Only upload audio you own or have rights to.</p></div>
      <div onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files) }}
        className={`rounded-3xl border-2 border-dashed ${drag ? 'border-emerald-400 bg-emerald-500/10' : 'border-white/10 bg-ink-850'} p-10 flex flex-col items-center text-center gap-3 transition`}>
        <UploadCloud className="w-12 h-12 text-emerald-400" />
        <div className="font-semibold text-lg">Drag audio files here</div>
        <div className="text-sm text-mist-400">MP3, WAV, FLAC, M4A, OGG or AAC · up to {data ? fmtBytes(data.maxFileBytes) : '…'} each</div>
        <button className="btn-primary mt-2" onClick={() => input.current?.click()}>Choose files</button>
        <input ref={input} type="file" multiple hidden accept=".mp3,.wav,.flac,.m4a,.ogg,.aac,audio/*" onChange={e => { e.target.files && addFiles(e.target.files); e.target.value = '' }} />
      </div>
      {data && <div className="card p-4"><div className="flex justify-between text-sm mb-2"><span>Storage</span><span className="text-mist-400">{fmtBytes(data.usedBytes)} of {fmtBytes(data.quotaBytes)}</span></div><div className="h-2 rounded bg-white/10"><div className="h-full rounded bg-emerald-500" style={{ width: `${pct}%` }} /></div></div>}
      {jobs.length > 0 && <div className="card divide-y divide-white/5">{jobs.map(j => (
        <div key={j.id} className="flex items-center gap-3 p-3">
          <FileAudio className="w-5 h-5 text-mist-400 shrink-0" />
          <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{j.file.name}</div>
            {j.state === 'error' ? <div className="text-xs text-red-400">{j.error}</div> : <div className="h-1.5 mt-1.5 rounded bg-white/10"><div className="h-full rounded bg-emerald-500 transition-all" style={{ width: `${j.progress * 100}%` }} /></div>}</div>
          {j.state === 'uploading' && <span className="text-xs text-mist-400 w-10 text-right">{Math.round(j.progress * 100)}%</span>}
          {j.state === 'done' && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
          {(j.state === 'done' || j.state === 'error') && <button aria-label="Dismiss" className="btn-icon w-8 h-8" onClick={() => setJobs(js => js.filter(x => x.id !== j.id))}><X className="w-4 h-4" /></button>}
        </div>))}</div>}
      <section>
        <h2 className="h-title mb-3">Your uploads</h2>
        {err ? <ErrorBox error={err} retry={load} /> : !data ? <Loading /> : data.items.length ? (
          <div className="card divide-y divide-white/5">{data.items.map((u, i) => (
            <div key={u.id} className="flex items-center gap-3 p-3">
              <button aria-label="Play" className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center" onClick={() => usePlayer.getState().playList(data.items, i, 'Your uploads')}><Play className="w-4 h-4 fill-current" /></button>
              <div className="min-w-0 flex-1"><div className="truncate font-medium">{u.title}</div><div className="truncate text-sm text-mist-400">{u.artists[0]?.name}{u.album?.name ? ` · ${u.album.name}` : ''} · {fmtBytes(u.size)}</div></div>
              <span className="text-sm text-mist-400 hidden sm:block">{fmtTime(u.duration)}</span>
              <button className="btn-icon" aria-label="Add to playlist" onClick={() => useUI.getState().openAdd([u])}>+</button>
              <button className="btn-icon" aria-label="Edit details" onClick={() => setEditing(u)}><Pencil className="w-4 h-4" /></button>
              <button className="btn-icon hover:!text-red-400" aria-label="Delete" onClick={() => del(u)}><Trash2 className="w-4 h-4" /></button>
            </div>))}</div>
        ) : <Empty icon={<UploadCloud />} title="No uploads yet" text="Your uploaded tracks appear here and in your library." />}
      </section>
      {editing && <EditUpload u={editing} onClose={() => setEditing(null)} onSaved={load} />}
    </div>
  )
}

function EditUpload({ u, onClose, onSaved }: { u: U; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(u.title), [artist, setArtist] = useState(u.artists[0]?.name === 'Unknown artist' ? '' : u.artists[0]?.name || ''), [album, setAlbum] = useState(u.album?.name || ''), [busy, setBusy] = useState(false)
  const save = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); try { await api(`/api/uploads/${u.uploadId}`, { method: 'PATCH', body: { title, artist, album } }); toast('Saved'); onSaved(); onClose() } catch (err) { toastErr(err) } finally { setBusy(false) } }
  return (
    <Modal open onClose={onClose} title="Edit track details">
      <form onSubmit={save} className="flex flex-col gap-3">
        <label className="text-sm text-mist-400">Title<input className="input mt-1" value={title} onChange={e => setTitle(e.target.value)} maxLength={200} /></label>
        <label className="text-sm text-mist-400">Artist<input className="input mt-1" value={artist} onChange={e => setArtist(e.target.value)} maxLength={200} /></label>
        <label className="text-sm text-mist-400">Album<input className="input mt-1" value={album} onChange={e => setAlbum(e.target.value)} maxLength={200} /></label>
        <button className="btn-primary mt-2" disabled={busy || !title.trim()}>{busy ? <Spinner className="w-5 h-5 !text-ink-950" /> : 'Save'}</button>
      </form>
    </Modal>
  )
}
