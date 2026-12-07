import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, FileSpreadsheet, ListPlus, Plus, QrCode, Share2, Waves } from 'lucide-react'
import { Art, Modal, Spinner } from './ui'
import { useUI } from '../store/ui'
import { useLibrary } from '../store/library'
import { useAuth } from '../store/auth'
import { toast, toastErr } from '../store/toast'
import { downloadFile, shareLink } from '../lib/native'
import { API_BASE } from '../lib/config'
import { tokenStore } from '../lib/api'
import type { Playlist } from '../lib/types'

export function CreatePlaylistModal() {
  const open = useUI(s => s.createOpen), setCreate = useUI(s => s.setCreate)
  const [name, setName] = useState(''), [desc, setDesc] = useState(''), [pub, setPub] = useState(false), [busy, setBusy] = useState(false)
  const nav = useNavigate()
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!name.trim()) return
    setBusy(true)
    try {
      const p = await useLibrary.getState().createPlaylist(name.trim(), desc, pub)
      const pending = useUI.getState().addTarget
      if (pending) { await useLibrary.getState().addToPlaylist(p.shareId, pending); useUI.getState().closeAdd() }
      else nav(`/p/${p.shareId}`)
      toast('Playlist created'); setCreate(false); setName(''); setDesc(''); setPub(false)
    } catch (err) { toastErr(err) } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={() => setCreate(false)} title="New playlist">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input autoFocus className="input" maxLength={120} placeholder="Playlist name" value={name} onChange={e => setName(e.target.value)} />
        <textarea className="input h-24 py-3" maxLength={1000} placeholder="Description (optional)" value={desc} onChange={e => setDesc(e.target.value)} />
        <label className="flex items-center justify-between card px-4 py-3 cursor-pointer">
          <span><span className="font-medium">Public playlist</span><span className="block text-sm text-mist-400">Anyone with the link can view it</span></span>
          <input type="checkbox" className="w-5 h-5 accent-emerald-500" checked={pub} onChange={e => setPub(e.target.checked)} />
        </label>
        <button className="btn-primary mt-2" disabled={busy || !name.trim()}>{busy ? <Spinner className="w-5 h-5 !text-ink-950" /> : 'Create'}</button>
      </form>
    </Modal>
  )
}

export function AddToPlaylistModal() {
  const target = useUI(s => s.addTarget), closeAdd = useUI(s => s.closeAdd)
  const allPl = useLibrary(s => s.playlists)
  const playlists = allPl.filter(p => p.isOwner !== false)
  if (!target) return null
  return (
    <Modal open onClose={closeAdd} title={target.length === 1 ? `Add “${target[0].title}”` : `Add ${target.length} songs`}>
      <button className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 text-left" onClick={() => useUI.getState().setCreate(true)}>
        <span className="w-12 h-12 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center"><Plus /></span><span className="font-semibold">New playlist</span>
      </button>
      <div className="max-h-[50vh] overflow-y-auto">
        {playlists.map(p => (
          <button key={p.shareId} className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 text-left" onClick={async () => { await useLibrary.getState().addToPlaylist(p.shareId, target); closeAdd() }}>
            <Art src={p.artwork?.startsWith('/') ? API_BASE + p.artwork : p.artwork} alt="" className="w-12 h-12" />
            <span className="min-w-0"><span className="block font-medium truncate">{p.name}</span><span className="text-sm text-mist-400">{p.trackCount} songs · {p.isPublic ? 'Public' : 'Private'}</span></span>
            <ListPlus className="ml-auto w-5 h-5 text-mist-400" />
          </button>
        ))}
        {!playlists.length && <p className="text-mist-400 text-sm p-3">You don't have any playlists yet.</p>}
      </div>
    </Modal>
  )
}

export function SignInPrompt() {
  const why = useAuth(s => s.signInPrompt), close = useAuth(s => s.closePrompt)
  const nav = useNavigate()
  return (
    <Modal open={!!why} onClose={close} title="Sign in to Frequencies">
      <p className="text-mist-300 mb-5">{why}</p>
      <div className="flex flex-col gap-2">
        <button className="btn-primary" onClick={() => { close(); nav('/login') }}>Sign in</button>
        <button className="btn-ghost" onClick={() => { close(); nav('/signup') }}>Create a free account</button>
      </div>
    </Modal>
  )
}

export function ExportModal({ p, open, onClose }: { p: Playlist; open: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  const safe = p.name.replace(/[^\w\- ]+/g, '_').trim() || 'playlist'
  const run = async (key: string, path: string, file: string) => {
    setBusy(key)
    try { toast(await downloadFile(path, file)) } catch (e) { toastErr(e) } finally { setBusy(null) }
  }
  const t = tokenStore.get()
  const img = (kind: string) => `${API_BASE}/api/playlists/${p.shareId}/${kind}${t && !p.isPublic ? `?token=${encodeURIComponent(t)}` : ''}`
  return (
    <Modal open={open} onClose={onClose} title="Export playlist" wide>
      {!p.isPublic && <div className="text-sm text-amber-300 bg-amber-500/10 rounded-xl px-4 py-3 mb-4">This playlist is private, so its QR and Wave Code only open for you. Make it public to share them.</div>}
      <div className="grid gap-3">
        <button className="card p-4 flex items-center gap-4 text-left hover:border-emerald-500/40" onClick={() => run('csv', `/api/playlists/${p.shareId}/export.csv`, `${safe}.csv`)}>
          <span className="w-12 h-12 rounded-xl bg-emerald-500 text-ink-950 flex items-center justify-center"><FileSpreadsheet /></span>
          <span className="flex-1"><span className="font-semibold block">Export as CSV</span><span className="text-sm text-mist-400">Title, artist, album, duration and track IDs (UTF-8)</span></span>
          {busy === 'csv' ? <Spinner /> : <Download className="text-mist-400" />}
        </button>
        <div className="card p-4 flex flex-col sm:flex-row items-center gap-4">
          <img src={img('qr.png')} alt="Playlist QR code" className="w-36 h-auto rounded-lg bg-white" />
          <div className="flex-1 text-center sm:text-left">
            <div className="font-semibold flex items-center gap-2 justify-center sm:justify-start"><QrCode className="w-5 h-5 text-emerald-400" />Export as QR code</div>
            <p className="text-sm text-mist-400 mt-1">High-resolution PNG that opens this playlist's page.</p>
            <button className="btn-ghost h-10 mt-3" onClick={() => run('qr', `/api/playlists/${p.shareId}/qr.png`, `${safe}-qr.png`)}>{busy === 'qr' ? <Spinner className="w-4 h-4" /> : <Download className="w-4 h-4" />}Download PNG</button>
          </div>
        </div>
        <div className="card p-4">
          <div className="font-semibold flex items-center gap-2"><Waves className="w-5 h-5 text-emerald-400" />Frequencies Wave Code</div>
          <p className="text-sm text-mist-400 mt-1">Our own scannable sound-wave code. Scan it in Frequencies under “Scan a Code”.</p>
          <img src={img('wavecode.png')} alt="Wave Code" className="w-full rounded-xl mt-3" />
          <button className="btn-ghost h-10 mt-3" onClick={() => run('wave', `/api/playlists/${p.shareId}/wavecode.png`, `${safe}-wavecode.png`)}>{busy === 'wave' ? <Spinner className="w-4 h-4" /> : <Download className="w-4 h-4" />}Download PNG</button>
        </div>
        <button className="btn-ghost" onClick={async () => { const r = await shareLink(p.name, p.shareUrl, `Listen to “${p.name}” on Frequencies`); if (r === 'copied') toast('Link copied') }}><Share2 className="w-4 h-4" />Share link</button>
      </div>
    </Modal>
  )
}
