import { Link, useParams } from 'react-router-dom'
import { Heart, ListPlus, Play, Share2, Shuffle } from 'lucide-react'
import { useFetch } from '../lib/useFetch'
import type { Collection, Track } from '../lib/types'
import { Art, ErrorBox, Loading, SectionHead } from '../components/ui'
import { TrackList } from '../components/TrackList'
import { Row } from '../components/Cards'
import { usePlayer } from '../store/player'
import { useAuth } from '../store/auth'
import { useUI } from '../store/ui'
import { api } from '../lib/api'
import { toast, toastErr } from '../store/toast'
import { shareLink } from '../lib/native'
import { artistsText, fmtLong } from '../lib/format'
import { useEffect, useState } from 'react'

function useSaved(kind: string, id?: string) {
  const user = useAuth(s => s.user)
  const [saved, setSaved] = useState(false)
  useEffect(() => { if (user && id) api<Collection[]>(`/api/library/saved?kind=${kind}`).then(l => setSaved(l.some(x => x.id === id))).catch(() => {}) }, [user?.id, id])
  const toggle = async (item: Collection) => {
    if (!useAuth.getState().requireAuth('Sign in to save to your library.')) return
    try {
      if (saved) await api(`/api/library/saved/${kind}/${encodeURIComponent(item.id)}`, { method: 'DELETE' })
      else await api('/api/library/saved', { body: { kind, id: item.id, title: item.title, subtitle: item.subtitle, thumbnail: item.thumbnail } })
      setSaved(!saved); toast(saved ? 'Removed from your library' : kind === 'artist' ? `Following ${item.title}` : 'Saved to your library')
    } catch (e) { toastErr(e) }
  }
  return { saved, toggle }
}

function Header({ art, kind, title, sub, meta, tracks, round = false, actions }: { art?: string | null; kind: string; title: string; sub?: React.ReactNode; meta?: string; tracks: Track[]; round?: boolean; actions?: React.ReactNode }) {
  const play = usePlayer(s => s.playList)
  return (
    <div className="flex flex-col md:flex-row md:items-end gap-6 px-4 md:px-8 pt-8 pb-6 bg-gradient-to-b from-emerald-900/40 to-transparent">
      <Art src={art} alt={title} round={round} className="w-48 h-48 md:w-56 md:h-56 shadow-2xl self-center md:self-auto" />
      <div className="min-w-0">
        <div className="text-xs uppercase tracking-[0.2em] text-mist-300">{kind}</div>
        <h1 className="text-3xl md:text-5xl font-extrabold mt-2 break-words">{title}</h1>
        {sub && <div className="text-mist-300 mt-3">{sub}</div>}
        {meta && <div className="text-sm text-mist-400 mt-1">{meta}</div>}
        <div className="flex flex-wrap items-center gap-3 mt-5">
          <button className="btn-primary h-12 px-7" disabled={!tracks.length} onClick={() => play(tracks, 0, title)}><Play className="w-5 h-5 fill-current" />Play</button>
          <button className="btn-ghost h-12" disabled={!tracks.length} onClick={() => { if (!usePlayer.getState().shuffle) usePlayer.getState().toggleShuffle(); play(tracks, Math.floor(Math.random() * tracks.length), title) }}><Shuffle className="w-4 h-4" />Shuffle</button>
          {actions}
        </div>
      </div>
    </div>
  )
}

const addAll = (tracks: Track[]) => useAuth.getState().requireAuth('Sign in to build playlists.') && useUI.getState().openAdd(tracks)

export function AlbumPage() {
  const { id } = useParams()
  const r = useFetch<any>(`/api/catalog/album/${id}`)
  const s = useSaved('album', id)
  if (r.loading) return <Loading />
  if (r.error) return <div className="p-8"><ErrorBox error={r.error} retry={r.reload} /></div>
  const a = r.data
  const item: Collection = { type: 'album', id: id!, title: a.title, subtitle: artistsText(a.artists), thumbnail: a.thumbnail }
  return (
    <div>
      <Header art={a.thumbnail} kind={a.type || 'Album'} title={a.title} tracks={a.tracks}
        sub={a.artists.map((x: any, i: number) => x.id ? <Link key={i} to={`/artist/${x.id}`} className="font-semibold hover:underline">{x.name}{i < a.artists.length - 1 ? ', ' : ''}</Link> : x.name)}
        meta={[a.year, `${a.tracks.length} songs`, a.duration].filter(Boolean).join(' • ')}
        actions={<>
          <button aria-label="Save album" className={`btn-icon w-12 h-12 border border-white/10 ${s.saved ? 'text-emerald-400' : ''}`} onClick={() => s.toggle(item)}><Heart className={`w-5 h-5 ${s.saved ? 'fill-current' : ''}`} /></button>
          <button aria-label="Add all to playlist" className="btn-icon w-12 h-12 border border-white/10" onClick={() => addAll(a.tracks)}><ListPlus className="w-5 h-5" /></button>
          <button aria-label="Share" className="btn-icon w-12 h-12 border border-white/10" onClick={async () => (await shareLink(a.title, `https://music.youtube.com/browse/${id}`)) === 'copied' && toast('Link copied')}><Share2 className="w-5 h-5" /></button>
        </>} />
      <div className="px-2 md:px-6 pb-10"><TrackList tracks={a.tracks} context={a.title} showArt={false} /></div>
    </div>
  )
}

export function CatalogPlaylistPage() {
  const { id } = useParams()
  const r = useFetch<any>(`/api/catalog/playlist/${id}?limit=200`)
  const s = useSaved('playlist', id)
  if (r.loading) return <Loading />
  if (r.error) return <div className="p-8"><ErrorBox error={r.error} retry={r.reload} /></div>
  const p = r.data
  const item: Collection = { type: 'playlist', id: id!, title: p.title, subtitle: p.author || '', thumbnail: p.thumbnail }
  const total = p.tracks.reduce((x: number, t: Track) => x + (t.duration || 0), 0)
  return (
    <div>
      <Header art={p.thumbnail} kind="Playlist" title={p.title} tracks={p.tracks} sub={p.description ? <span className="line-clamp-2">{p.description}</span> : undefined}
        meta={[p.author, `${p.tracks.length} songs`, total ? fmtLong(total) : ''].filter(Boolean).join(' • ')}
        actions={<>
          <button aria-label="Save playlist" className={`btn-icon w-12 h-12 border border-white/10 ${s.saved ? 'text-emerald-400' : ''}`} onClick={() => s.toggle(item)}><Heart className={`w-5 h-5 ${s.saved ? 'fill-current' : ''}`} /></button>
          <button aria-label="Copy into my playlist" className="btn-icon w-12 h-12 border border-white/10" onClick={() => addAll(p.tracks)}><ListPlus className="w-5 h-5" /></button>
          <button aria-label="Share" className="btn-icon w-12 h-12 border border-white/10" onClick={async () => (await shareLink(p.title, `https://music.youtube.com/playlist?list=${id}`)) === 'copied' && toast('Link copied')}><Share2 className="w-5 h-5" /></button>
        </>} />
      <div className="px-2 md:px-6 pb-10"><TrackList tracks={p.tracks} context={p.title} /></div>
    </div>
  )
}

export function ArtistPage() {
  const { id } = useParams()
  const r = useFetch<any>(`/api/catalog/artist/${id}`)
  const s = useSaved('artist', id)
  const play = usePlayer(st => st.playList)
  if (r.loading) return <Loading />
  if (r.error) return <div className="p-8"><ErrorBox error={r.error} retry={r.reload} /></div>
  const a = r.data
  const item: Collection = { type: 'artist', id: id!, title: a.name, subtitle: a.subscribers ? `${a.subscribers} subscribers` : '', thumbnail: a.thumbnail }
  return (
    <div>
      <div className="relative h-72 md:h-96 overflow-hidden">
        {a.thumbnail && <img src={a.thumbnail} alt="" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover object-top opacity-60" />}
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/40 to-transparent" />
        <div className="absolute bottom-6 left-4 md:left-8 right-4">
          <div className="text-xs uppercase tracking-[0.2em] text-mist-300">Artist</div>
          <h1 className="text-4xl md:text-7xl font-extrabold mt-1">{a.name}</h1>
          {a.subscribers && <div className="text-mist-300 mt-2">{a.subscribers} subscribers</div>}
          <div className="flex gap-3 mt-4">
            <button className="btn-primary h-12 px-7" disabled={!a.songs.length} onClick={() => play(a.songs, 0, a.name)}><Play className="w-5 h-5 fill-current" />Play</button>
            <button className={`btn-ghost h-12 ${s.saved ? '!border-emerald-500 text-emerald-400' : ''}`} onClick={() => s.toggle(item)}>{s.saved ? 'Following' : 'Follow'}</button>
          </div>
        </div>
      </div>
      <div className="px-4 md:px-8 pb-10 flex flex-col gap-10">
        {a.songs.length > 0 && <section><SectionHead title="Popular" /><TrackList tracks={a.songs} context={a.name} header={false} /></section>}
        {a.albums.length > 0 && <section><SectionHead title="Albums" /><Row items={a.albums} /></section>}
        {a.singles.length > 0 && <section><SectionHead title="Singles & EPs" /><Row items={a.singles} /></section>}
        {a.related.length > 0 && <section><SectionHead title="Fans also like" /><Row items={a.related} /></section>}
        {a.description && <section className="card p-6"><h2 className="font-bold text-lg mb-2">About</h2><p className="text-mist-300 whitespace-pre-line leading-relaxed">{a.description}</p></section>}
      </div>
    </div>
  )
}
