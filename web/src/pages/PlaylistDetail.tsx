import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Copy, Download, Globe, ImagePlus, Lock, MoreHorizontal, Pencil, Play, Search, Share2, Shuffle, Trash2 } from 'lucide-react'
import { absUrl, api } from '../lib/api'
import type { Playlist, Track } from '../lib/types'
import { Art, Empty, ErrorBox, Loading, Modal, Spinner } from '../components/ui'
import { TrackList } from '../components/TrackList'
import { ExportModal } from '../components/Modals'
import { usePlayer } from '../store/player'
import { useLibrary } from '../store/library'
import { useAuth } from '../store/auth'
import { toast, toastErr } from '../store/toast'
import { shareLink } from '../lib/native'
import { fmtLong } from '../lib/format'

export default function PlaylistDetail() {
  const { shareId } = useParams()
  const user = useAuth(s => s.user)
  const nav = useNavigate()
  const [p, setP] = useState<Playlist | null>(null)
  const [err, setErr] = useState<any>(null)
  const [edit, setEdit] = useState(false), [exp, setExp] = useState(false), [menu, setMenu] = useState(false), [add, setAdd] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const load = () => { setErr(null); api<Playlist>(`/api/playlists/${shareId}`).then(setP).catch(setErr) }
  useEffect(load, [shareId, user?.id])
  const sync = (np: Playlist) => { setP(np); useLibrary.setState(s => ({ playlists: s.playlists.map(x => x.shareId === np.shareId ? np : x) })) }
  if (err) return <div className="p-8"><ErrorBox error={err} retry={err.status === 404 ? undefined : load} />{err.status === 404 && !user && <div className="text-center mt-4"><button className="btn-primary" onClick={() => nav('/login')}>Sign in</button></div>}</div>
  if (!p) return <Loading />
  const tracks = p.tracks || []
  const owner = p.isOwner
  const move = async (i: number, d: -1 | 1) => {
    const j = i + d; if (j < 0 || j >= tracks.length) return
    const ids = tracks.map(t => t.entryId!); [ids[i], ids[j]] = [ids[j], ids[i]]
    const optimistic = [...tracks]; [optimistic[i], optimistic[j]] = [optimistic[j], optimistic[i]]; setP({ ...p, tracks: optimistic })
    try { sync(await api(`/api/playlists/${p.shareId}/order`, { method: 'PUT', body: { entryIds: ids } })) } catch (e) { toastErr(e); load() }
  }
  const removeTrack = async (t: Track) => { try { sync(await api(`/api/playlists/${p.shareId}/tracks/${t.entryId}`, { method: 'DELETE' })); toast('Removed from playlist') } catch (e) { toastErr(e) } }
  const del = async () => {
    if (!confirm(`Delete “${p.name}”? This can't be undone.`)) return
    try { await api(`/api/playlists/${p.shareId}`, { method: 'DELETE' }); useLibrary.setState(s => ({ playlists: s.playlists.filter(x => x.shareId !== p.shareId) })); toast('Playlist deleted'); nav('/playlists') } catch (e) { toastErr(e) }
  }
  const dup = async () => {
    if (!useAuth.getState().requireAuth('Sign in to save a copy.')) return
    try { const np = await api<Playlist>(`/api/playlists/${p.shareId}/duplicate`, { method: 'POST' }); useLibrary.getState().refreshPlaylists(); toast('Copy saved to your playlists'); nav(`/p/${np.shareId}`) } catch (e) { toastErr(e) }
  }
  const togglePublic = async () => { try { const np = await api<Playlist>(`/api/playlists/${p.shareId}`, { method: 'PATCH', body: { isPublic: !p.isPublic } }); sync(np); toast(np.isPublic ? 'Playlist is now public' : 'Playlist is now private') } catch (e) { toastErr(e) } }
  const setArt = async (f: File) => {
    const fd = new FormData(); fd.append('file', f)
    try { sync(await api(`/api/playlists/${p.shareId}/artwork`, { form: fd })); toast('Artwork updated') } catch (e) { toastErr(e) }
  }
  const share = async () => {
    if (!p.isPublic && owner) { toast('Make the playlist public so others can open the link', 'info') }
    const r = await shareLink(p.name, p.shareUrl, `Listen to “${p.name}” on Frequencies`); if (r === 'copied') toast('Link copied')
  }
  return (
    <div>
      <div className="flex flex-col md:flex-row md:items-end gap-6 px-4 md:px-8 pt-8 pb-6 bg-gradient-to-b from-emerald-900/40 to-transparent">
        <div className="relative self-center md:self-auto group">
          <Art src={absUrl(p.artwork)} alt={p.name} className="w-48 h-48 md:w-56 md:h-56 shadow-2xl" />
          {owner && <button className="absolute inset-0 rounded-xl bg-black/60 opacity-0 group-hover:opacity-100 focus:opacity-100 flex flex-col items-center justify-center gap-2 transition" onClick={() => fileRef.current?.click()}><ImagePlus className="w-8 h-8" /><span className="text-sm">Change artwork</span></button>}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => e.target.files?.[0] && setArt(e.target.files[0])} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs uppercase tracking-[0.2em] text-mist-300 flex items-center gap-2">{p.isPublic ? <Globe className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}{p.isPublic ? 'Public playlist' : 'Private playlist'}</div>
          <h1 className="text-3xl md:text-5xl font-extrabold mt-2 break-words">{p.name}</h1>
          {p.description && <p className="text-mist-300 mt-2">{p.description}</p>}
          <div className="text-sm text-mist-400 mt-2">{p.owner.name} · {tracks.length} songs{p.duration ? ` · ${fmtLong(p.duration)}` : ''}</div>
          <div className="flex flex-wrap items-center gap-3 mt-5 relative">
            <button className="btn-primary h-12 px-7" disabled={!tracks.length} onClick={() => usePlayer.getState().playList(tracks, 0, p.name)}><Play className="w-5 h-5 fill-current" />Play</button>
            <button className="btn-ghost h-12" disabled={!tracks.length} onClick={() => { if (!usePlayer.getState().shuffle) usePlayer.getState().toggleShuffle(); usePlayer.getState().playList(tracks, Math.floor(Math.random() * tracks.length), p.name) }}><Shuffle className="w-4 h-4" />Shuffle</button>
            <button className="btn-ghost h-12" onClick={share}><Share2 className="w-4 h-4" />Share</button>
            <button className="btn-ghost h-12 !border-emerald-500/50 text-emerald-300" onClick={() => setExp(true)}><Download className="w-4 h-4" />Export</button>
            <button aria-label="More" className="btn-icon w-12 h-12 border border-white/10" onClick={() => setMenu(m => !m)}><MoreHorizontal /></button>
            {menu && <div className="absolute top-14 right-0 md:left-auto z-30 w-60 rounded-2xl bg-ink-700 border border-white/10 p-1.5 shadow-2xl" onMouseLeave={() => setMenu(false)}>
              {owner && <MenuBtn icon={Pencil} label="Edit details" onClick={() => setEdit(true)} />}
              {owner && <MenuBtn icon={p.isPublic ? Lock : Globe} label={p.isPublic ? 'Make private' : 'Make public'} onClick={togglePublic} />}
              {owner && <MenuBtn icon={Search} label="Add songs" onClick={() => setAdd(true)} />}
              <MenuBtn icon={Copy} label="Duplicate playlist" onClick={dup} />
              {owner && <MenuBtn icon={Trash2} label="Delete playlist" danger onClick={del} />}
            </div>}
          </div>
        </div>
      </div>
      <div className="px-2 md:px-6 pb-10">
        {tracks.length ? <TrackList tracks={tracks} context={p.name} onMove={owner ? move : undefined} extraFor={owner ? t => [{ label: 'Remove from this playlist', icon: Trash2, danger: true, onClick: () => removeTrack(t) }] : undefined} />
          : <Empty title="This playlist is empty" text={owner ? 'Search for songs and add them here.' : 'Nothing here yet.'} action={owner ? <button className="btn-primary" onClick={() => setAdd(true)}>Add songs</button> : undefined} />}
      </div>
      {edit && <EditModal p={p} onClose={() => setEdit(false)} onSaved={sync} />}
      <ExportModal p={p} open={exp} onClose={() => setExp(false)} />
      {add && <AddSongsModal p={p} onClose={() => { setAdd(false) }} onAdded={sync} />}
    </div>
  )
}

function MenuBtn({ icon: I, label, onClick, danger }: { icon: any; label: string; onClick: () => void; danger?: boolean }) {
  return <button onClick={onClick} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm hover:bg-white/5 ${danger ? 'text-red-400' : ''}`}><I className="w-4 h-4" />{label}</button>
}

function EditModal({ p, onClose, onSaved }: { p: Playlist; onClose: () => void; onSaved: (p: Playlist) => void }) {
  const [name, setName] = useState(p.name), [desc, setDesc] = useState(p.description), [pub, setPub] = useState(p.isPublic), [busy, setBusy] = useState(false)
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    try { onSaved(await api(`/api/playlists/${p.shareId}`, { method: 'PATCH', body: { name, description: desc, isPublic: pub } })); toast('Saved'); onClose() } catch (err) { toastErr(err) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Edit details">
      <form onSubmit={save} className="flex flex-col gap-3">
        <input className="input" maxLength={120} value={name} onChange={e => setName(e.target.value)} />
        <textarea className="input h-28 py-3" maxLength={1000} placeholder="Add a description" value={desc} onChange={e => setDesc(e.target.value)} />
        <label className="flex items-center justify-between card px-4 py-3"><span className="font-medium">Public</span><input type="checkbox" className="w-5 h-5 accent-emerald-500" checked={pub} onChange={e => setPub(e.target.checked)} /></label>
        <button className="btn-primary" disabled={busy || !name.trim()}>{busy ? <Spinner className="w-5 h-5 !text-ink-950" /> : 'Save'}</button>
      </form>
    </Modal>
  )
}

function AddSongsModal({ p, onClose, onAdded }: { p: Playlist; onClose: () => void; onAdded: (p: Playlist) => void }) {
  const [q, setQ] = useState(''), [res, setRes] = useState<Track[]>([]), [busy, setBusy] = useState(false)
  const [ups, setUps] = useState<Track[]>([])
  useEffect(() => { api<any>('/api/uploads').then(r => setUps(r.items)).catch(() => {}) }, [])
  const search = async (e: React.FormEvent) => { e.preventDefault(); if (!q.trim()) return; setBusy(true); try { setRes((await api<any>(`/api/catalog/search?q=${encodeURIComponent(q)}&type=songs&limit=20`)).songs) } catch (err) { toastErr(err) } finally { setBusy(false) } }
  const addOne = async (t: Track) => {
    try { const r = await api<any>(`/api/playlists/${p.shareId}/tracks`, { body: { tracks: [{ id: t.id, source: t.source, videoId: t.videoId, title: t.title, artists: t.artists, album: t.album || null, duration: t.duration ?? null, thumbnail: t.thumbnail || null }] } }); onAdded(r.playlist); toast(r.added ? 'Added' : 'Already in playlist', r.added ? 'ok' : 'info') } catch (err) { toastErr(err) }
  }
  const list = q && res.length ? res : ups
  return (
    <Modal open onClose={onClose} title={`Add to ${p.name}`} wide>
      <form onSubmit={search} className="flex gap-2 mb-3"><input autoFocus className="input" placeholder="Search songs" value={q} onChange={e => setQ(e.target.value)} /><button className="btn-primary h-12">{busy ? <Spinner className="w-5 h-5 !text-ink-950" /> : 'Search'}</button></form>
      {!q && ups.length > 0 && <div className="text-xs uppercase tracking-wider text-mist-500 px-2 mb-1">Your uploads</div>}
      <div className="max-h-[55vh] overflow-y-auto">
        {list.map(t => (
          <div key={t.id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/5">
            <Art src={t.thumbnail} alt="" className="w-11 h-11 rounded-lg" />
            <div className="min-w-0 flex-1"><div className="truncate font-medium">{t.title}</div><div className="truncate text-sm text-mist-400">{t.artists.map(a => a.name).join(', ')}</div></div>
            <button className="btn-ghost h-9 px-4" onClick={() => addOne(t)}>Add</button>
          </div>
        ))}
        {!list.length && <p className="text-mist-400 text-sm p-2">Search the catalogue to add songs.</p>}
      </div>
    </Modal>
  )
}
