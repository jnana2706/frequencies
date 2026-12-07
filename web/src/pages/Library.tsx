import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Clock, Heart, ListMusic, Plus, Trash2, Upload as UploadIcon } from 'lucide-react'
import { useAuth } from '../store/auth'
import { useLibrary } from '../store/library'
import { useUI } from '../store/ui'
import { useFetch } from '../lib/useFetch'
import type { Collection, Playlist, Track } from '../lib/types'
import { Art, Empty, ErrorBox, Loading, SectionHead } from '../components/ui'
import { CollectionCard, Row } from '../components/Cards'
import { TrackList } from '../components/TrackList'
import { absUrl, api } from '../lib/api'
import { ago, fmtLong } from '../lib/format'
import { usePlayer } from '../store/player'
import { toast, toastErr } from '../store/toast'

export function NeedsAuth({ what }: { what: string }) {
  const nav = useNavigate()
  return <div className="px-4 md:px-8 py-10"><Empty title={`Sign in to see ${what}`} text="Guests can browse and search the full catalogue. Create a free account to listen and keep a library." action={<div className="flex gap-2"><button className="btn-primary" onClick={() => nav('/login')}>Sign in</button><button className="btn-ghost" onClick={() => nav('/signup')}>Sign up</button></div>} /></div>
}

export function PlaylistCard({ p }: { p: Playlist }) {
  return (
    <Link to={`/p/${p.shareId}`} className="group">
      <Art src={absUrl(p.artwork)} alt={p.name} className="w-full aspect-square shadow-lg" />
      <div className="mt-2.5 font-semibold truncate">{p.name}</div>
      <div className="text-sm text-mist-400 truncate">{p.trackCount} songs · {p.isPublic ? 'Public' : 'Private'}</div>
    </Link>
  )
}

const FILTERS = [['all', 'All'], ['playlists', 'Playlists'], ['artists', 'Artists'], ['albums', 'Albums']] as const

export default function Library() {
  const user = useAuth(s => s.user)
  const playlists = useLibrary(s => s.playlists)
  const [f, setF] = useState<string>('all')
  const saved = useFetch<Collection[]>(user ? '/api/library/saved' : null, [user?.id])
  const sum = useFetch<any>(user ? '/api/library/summary' : null, [user?.id])
  useEffect(() => { if (user) useLibrary.getState().refreshPlaylists() }, [user?.id])
  if (!user) return <NeedsAuth what="your library" />
  const artists = (saved.data || []).filter(x => x.type === 'artist'), albums = (saved.data || []).filter(x => x.type === 'album'), savedPl = (saved.data || []).filter(x => x.type === 'playlist')
  const tiles = [
    { to: '/liked', label: 'Liked Songs', n: `${sum.data?.likes ?? '–'} songs`, icon: Heart, bg: 'from-violet-600 to-indigo-800' },
    { to: '/playlists', label: 'My Playlists', n: `${sum.data?.playlists ?? '–'} playlists`, icon: ListMusic, bg: 'from-emerald-600 to-emerald-900' },
    { to: '/history', label: 'Recently Played', n: `${sum.data?.history ?? '–'} plays`, icon: Clock, bg: 'from-fuchsia-600 to-purple-900' },
    { to: '/upload', label: 'Uploaded Music', n: `${sum.data?.uploads ?? '–'} files`, icon: UploadIcon, bg: 'from-sky-600 to-blue-900' },
  ]
  return (
    <div className="px-4 md:px-8 py-6 flex flex-col gap-8">
      <div className="flex items-center justify-between"><h1 className="text-3xl md:text-4xl font-extrabold">Your Library</h1>
        <button className="btn-primary h-10" onClick={() => useUI.getState().setCreate(true)}><Plus className="w-4 h-4" />New playlist</button></div>
      <div className="flex gap-2 overflow-x-auto">{FILTERS.map(([k, l]) => <button key={k} className={`chip shrink-0 ${f === k ? 'chip-on' : ''}`} onClick={() => setF(k)}>{l}</button>)}</div>
      {f === 'all' && <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{tiles.map(t => (
        <Link key={t.to} to={t.to} className={`rounded-2xl p-4 bg-gradient-to-br ${t.bg} min-h-[110px] flex flex-col justify-between hover:brightness-110`}>
          <t.icon className="w-7 h-7" /><div><div className="font-bold">{t.label}</div><div className="text-sm text-white/70">{t.n}</div></div>
        </Link>))}</div>}
      {(f === 'all' || f === 'playlists') && <section><SectionHead title="Playlists" to={f === 'all' ? '/playlists' : undefined} />
        {playlists.length || savedPl.length ? <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-5">{playlists.slice(0, f === 'all' ? 6 : 999).map(p => <PlaylistCard key={p.shareId} p={p} />)}{(f === 'playlists' ? savedPl : []).map(c => <div key={c.id} className="[&>*]:w-auto"><CollectionCard c={c} /></div>)}</div>
          : <Empty title="No playlists yet" text="Create one, or add songs from anywhere with the ⋯ menu." action={<button className="btn-primary" onClick={() => useUI.getState().setCreate(true)}>Create playlist</button>} />}</section>}
      {(f === 'all' || f === 'artists') && <section><SectionHead title="Artists you follow" to={f === 'all' ? '/artists' : undefined} />{artists.length ? <Row items={artists} /> : <p className="text-mist-400">Follow artists from their page to see them here.</p>}</section>}
      {(f === 'all' || f === 'albums') && <section><SectionHead title="Saved albums" to={f === 'all' ? '/albums' : undefined} />{albums.length ? <Row items={albums} /> : <p className="text-mist-400">Tap the heart on an album to save it.</p>}</section>}
      {saved.error && <ErrorBox error={saved.error} retry={saved.reload} />}
    </div>
  )
}

export function LikedPage() {
  const user = useAuth(s => s.user)
  const likes = useLibrary(s => s.likes)
  const r = useFetch<Track[]>(user ? '/api/library/likes' : null, [user?.id, likes.size])
  if (!user) return <NeedsAuth what="your liked songs" />
  const tracks = r.data || []
  return (
    <div>
      <div className="flex flex-col md:flex-row md:items-end gap-6 px-4 md:px-8 pt-8 pb-6 bg-gradient-to-b from-violet-800/50 to-transparent">
        <div className="w-48 h-48 md:w-56 md:h-56 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-800 flex items-center justify-center shadow-2xl self-center md:self-auto"><Heart className="w-20 h-20 fill-white" /></div>
        <div><div className="text-xs uppercase tracking-[0.2em] text-mist-300">Playlist</div><h1 className="text-4xl md:text-6xl font-extrabold mt-2">Liked Songs</h1>
          <div className="text-mist-300 mt-3">{user.display_name} · {tracks.length} songs</div>
          <button className="btn-primary h-12 px-7 mt-5" disabled={!tracks.length} onClick={() => usePlayer.getState().playList(tracks, 0, 'Liked Songs')}>Play</button></div>
      </div>
      <div className="px-2 md:px-6 pb-10">{r.loading && !r.data ? <Loading /> : r.error ? <ErrorBox error={r.error} retry={r.reload} /> : tracks.length ? <TrackList tracks={tracks} context="Liked Songs" />
        : <Empty icon={<Heart />} title="Songs you like will appear here" text="Tap the heart on any song to save it." />}</div>
    </div>
  )
}

export function MyPlaylistsPage() {
  const user = useAuth(s => s.user), playlists = useLibrary(s => s.playlists)
  useEffect(() => { if (user) useLibrary.getState().refreshPlaylists() }, [user?.id])
  if (!user) return <NeedsAuth what="your playlists" />
  return (
    <div className="px-4 md:px-8 py-6">
      <div className="flex items-center justify-between mb-6"><h1 className="text-3xl md:text-4xl font-extrabold">My Playlists</h1><button className="btn-primary h-10" onClick={() => useUI.getState().setCreate(true)}><Plus className="w-4 h-4" />New playlist</button></div>
      {playlists.length ? <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-5">{playlists.map(p => <PlaylistCard key={p.shareId} p={p} />)}</div>
        : <Empty icon={<ListMusic />} title="Create your first playlist" text="Collect songs, reorder them, then share or export as CSV, QR or a Wave Code." action={<button className="btn-primary" onClick={() => useUI.getState().setCreate(true)}>Create playlist</button>} />}
    </div>
  )
}

function SavedGrid({ kind, title, empty, extra }: { kind: string; title: string; empty: string; extra?: React.ReactNode }) {
  const user = useAuth(s => s.user)
  const r = useFetch<Collection[]>(user ? `/api/library/saved?kind=${kind}` : null, [user?.id])
  return (
    <div className="px-4 md:px-8 py-6 flex flex-col gap-10">
      <h1 className="text-3xl md:text-4xl font-extrabold">{title}</h1>
      {user ? (r.loading ? <Loading /> : r.error ? <ErrorBox error={r.error} retry={r.reload} /> : r.data!.length ?
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-5 [&>*]:w-auto">{r.data!.map(c => <CollectionCard key={c.id} c={c} />)}</div> : <p className="text-mist-400">{empty}</p>)
        : <p className="text-mist-400">Sign in to keep your own collection.</p>}
      {extra}
    </div>
  )
}

export function ArtistsPage() {
  const charts = useFetch<{ artists: Collection[] }>('/api/catalog/charts?country=IN')
  return <SavedGrid kind="artist" title="Artists" empty="You aren't following anyone yet." extra={<section><SectionHead title="Top artists right now" />{charts.data ? <Row items={charts.data.artists} /> : charts.error ? <ErrorBox error={charts.error} /> : <Loading />}</section>} />
}

export function AlbumsPage() {
  const nr = useFetch<Collection[]>('/api/catalog/new-releases')
  return <SavedGrid kind="album" title="Albums" empty="No saved albums yet." extra={<section><SectionHead title="New releases" />{nr.data ? <Row items={nr.data} /> : nr.error ? <ErrorBox error={nr.error} /> : <Loading />}</section>} />
}

export function HistoryPage() {
  const user = useAuth(s => s.user)
  const r = useFetch<Track[]>(user ? '/api/library/history?limit=200' : null, [user?.id])
  if (!user) return <NeedsAuth what="your listening history" />
  const clear = async () => { if (!confirm('Clear your listening history?')) return; try { await api('/api/library/history', { method: 'DELETE' }); r.setData([]); toast('History cleared') } catch (e) { toastErr(e) } }
  const tracks = r.data || []
  return (
    <div className="px-4 md:px-8 py-6">
      <div className="flex items-center justify-between mb-6"><h1 className="text-3xl md:text-4xl font-extrabold">Recently Played</h1>{tracks.length > 0 && <button className="btn-ghost h-10" onClick={clear}><Trash2 className="w-4 h-4" />Clear</button>}</div>
      {r.loading ? <Loading /> : r.error ? <ErrorBox error={r.error} retry={r.reload} /> : tracks.length ? (
        <><p className="text-sm text-mist-400 mb-3">Last played {ago(tracks[0].played_at!)}</p><TrackList tracks={tracks} context="Recently Played" /></>
      ) : <Empty icon={<Clock />} title="Nothing played yet" text="Songs you play show up here." />}
    </div>
  )
}
export { fmtLong }
