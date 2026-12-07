import { useNavigate } from 'react-router-dom'
import { Clock, Heart, ListMusic, Play, Search, Upload, Zap } from 'lucide-react'
import { useAuth } from '../store/auth'
import { useFetch } from '../lib/useFetch'
import type { Collection, Section, Track } from '../lib/types'
import { ErrorBox, RowSkeleton, SectionHead } from '../components/ui'
import { Row } from '../components/Cards'
import { greeting } from '../lib/format'
import { usePlayer } from '../store/player'
import { useState } from 'react'

export default function Home() {
  const user = useAuth(s => s.user)
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const home = useFetch<Section[]>('/api/catalog/home')
  const charts = useFetch<{ playlists: Collection[]; artists: Collection[] }>('/api/catalog/charts?country=IN')
  const recent = useFetch<Track[]>(user ? '/api/library/history?limit=20' : null, [user?.id])
  const quick = [
    { label: 'Liked Songs', sub: 'Your favourites', icon: Heart, to: '/liked', c: 'text-pink-400' },
    { label: 'My Playlists', sub: 'Your collections', icon: ListMusic, to: '/playlists', c: 'text-emerald-400' },
    { label: 'Recently Played', sub: 'Pick up again', icon: Clock, to: '/history', c: 'text-violet-400' },
    { label: 'Upload Music', sub: 'Add your files', icon: Upload, to: '/upload', c: 'text-sky-400' },
  ]
  const recentUnique = (recent.data || []).filter((t, i, a) => a.findIndex(x => x.id === t.id) === i).slice(0, 12)
  const startListening = () => {
    const first = home.data?.find(s => s.items.some(i => (i as any).source))
    const tracks = (first?.items.filter(i => (i as any).source) || []) as Track[]
    if (tracks.length) usePlayer.getState().playList(tracks, 0, first!.title)
    else nav('/discover')
  }
  return (
    <div className="px-4 md:px-8 py-6 flex flex-col gap-10">
      <div className="grid xl:grid-cols-[1fr_340px] gap-5">
        <section className="relative overflow-hidden rounded-3xl border border-emerald-500/20 bg-gradient-to-br from-emerald-900/70 via-ink-850 to-ink-900 p-6 md:p-10 min-h-[240px]">
          <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-emerald-500/20 blur-3xl" />
          <svg className="absolute right-0 bottom-0 w-2/3 opacity-30" viewBox="0 0 400 120" aria-hidden>
            {Array.from({ length: 50 }).map((_, i) => { const h = 20 + Math.abs(Math.sin(i * 0.55)) * 90; return <rect key={i} x={i * 8} y={120 - h} width="4" height={h} rx="2" fill="#1ed760" /> })}
          </svg>
          <div className="relative">
            <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight leading-tight">{user ? <>{greeting()},<br /><span className="text-emerald-400">{user.display_name}!</span></> : <>Your music.<br /><span className="text-emerald-400">Your library.</span></>}</h1>
            <p className="text-mist-300 mt-3 max-w-md">{user ? "Let's find your next favourite track ♫" : 'Discover music, organise playlists and share them with a link, a QR or a Wave Code.'}</p>
            <form className="mt-5 max-w-lg md:hidden" onSubmit={e => { e.preventDefault(); q.trim() && nav(`/search?q=${encodeURIComponent(q.trim())}`) }}>
              <label className="relative block"><Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-mist-400" />
                <input className="input pl-12" placeholder="Search songs, artists and albums…" value={q} onChange={e => setQ(e.target.value)} /></label>
            </form>
            <button className="btn-primary mt-6 h-12 px-7 text-base" onClick={startListening}><Play className="w-5 h-5 fill-current" />Start Listening</button>
          </div>
        </section>
        <section className="card p-5">
          <h2 className="font-bold text-lg flex items-center gap-2 mb-4"><Zap className="w-5 h-5 text-emerald-400 fill-current" />Quick Access</h2>
          <div className="grid grid-cols-2 gap-3">
            {quick.map(x => (
              <button key={x.to} onClick={() => nav(x.to)} className="rounded-2xl bg-ink-800 hover:bg-ink-700 border border-white/5 p-4 text-left transition">
                <x.icon className={`w-7 h-7 ${x.c}`} />
                <div className="font-semibold mt-3 leading-tight">{x.label}</div>
                <div className="text-xs text-mist-400 mt-0.5">{x.sub}</div>
              </button>
            ))}
          </div>
        </section>
      </div>

      {user && recentUnique.length > 0 && <section><SectionHead title="Recently Played" to="/history" /><Row items={recentUnique} /></section>}

      <section>
        <SectionHead title="Trending Now" to="/discover" />
        {charts.loading ? <RowSkeleton /> : charts.error ? <ErrorBox error={charts.error} retry={charts.reload} /> : <Row items={charts.data!.playlists} />}
      </section>

      {home.loading ? <><RowSkeleton /><RowSkeleton /></> : home.error ? <ErrorBox error={home.error} retry={home.reload} /> :
        home.data!.map(s => <section key={s.title}><SectionHead title={s.title} /><Row items={s.items} /></section>)}

      {charts.data && charts.data.artists.length > 0 && <section><SectionHead title="Top Artists" to="/artists" /><Row items={charts.data.artists.slice(0, 14)} /></section>}
    </div>
  )
}
