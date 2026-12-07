import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Search as SearchIcon, X } from 'lucide-react'
import { api } from '../lib/api'
import type { SearchResult, Track } from '../lib/types'
import { isTrack } from '../lib/types'
import { Empty, ErrorBox, Loading, SectionHead } from '../components/ui'
import { Row, ItemCard } from '../components/Cards'
import { TrackList } from '../components/TrackList'
import { useFetch } from '../lib/useFetch'

const TABS = [['all', 'All'], ['songs', 'Songs'], ['artists', 'Artists'], ['albums', 'Albums'], ['playlists', 'Playlists']] as const

export default function Search() {
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const q = params.get('q') || '', type = params.get('type') || 'all'
  const [text, setText] = useState(q)
  const [sugs, setSugs] = useState<string[]>([])
  const [showSug, setShowSug] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const res = useFetch<SearchResult>(q ? `/api/catalog/search?q=${encodeURIComponent(q)}&type=${type}&limit=${type === 'all' ? 20 : 40}` : null)
  const moods = useFetch<{ group: string; title: string; params: string }[]>(q ? null : '/api/catalog/moods')
  useEffect(() => { setText(q) }, [q])
  useEffect(() => { if (!q) inputRef.current?.focus() }, [])
  useEffect(() => {
    if (!text.trim() || text === q) { setSugs([]); return }
    const ac = new AbortController()
    const id = setTimeout(() => api<string[]>(`/api/catalog/suggest?q=${encodeURIComponent(text.trim())}`, { signal: ac.signal }).then(setSugs).catch(() => {}), 220)
    return () => { clearTimeout(id); ac.abort() }
  }, [text])
  const go = (v: string, t = type) => { setShowSug(false); if (v.trim()) setParams({ q: v.trim(), type: t }) }
  const r = res.data
  const empty = r && !r.songs.length && !r.artists.length && !r.albums.length && !r.playlists.length && !r.top.length
  const colors = ['from-emerald-600', 'from-violet-600', 'from-pink-600', 'from-sky-600', 'from-amber-600', 'from-rose-600', 'from-teal-600', 'from-indigo-600']
  return (
    <div className="px-4 md:px-8 py-6">
      <div className="relative max-w-3xl">
        <form className="flex items-center gap-2" onSubmit={e => { e.preventDefault(); go(text) }}>
          <button type="button" className="btn-icon md:hidden" aria-label="Back" onClick={() => nav(-1)}><ArrowLeft /></button>
          <label className="relative flex-1">
            <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-mist-400" />
            <input ref={inputRef} className="input rounded-full pl-12 pr-11 h-12" placeholder="What do you want to listen to?" value={text}
              onChange={e => { setText(e.target.value); setShowSug(true) }} onFocus={() => setShowSug(true)} onBlur={() => setTimeout(() => setShowSug(false), 150)} />
            {text && <button type="button" aria-label="Clear" className="absolute right-3 top-1/2 -translate-y-1/2 text-mist-400" onClick={() => { setText(''); setParams({}); inputRef.current?.focus() }}><X className="w-5 h-5" /></button>}
          </label>
        </form>
        {showSug && sugs.length > 0 && (
          <div className="absolute z-20 mt-2 left-0 right-0 md:ml-0 ml-12 rounded-2xl bg-ink-700 border border-white/10 p-1.5 shadow-2xl">
            {sugs.map(s => <button key={s} onMouseDown={() => { setText(s); go(s) }} className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/5"><SearchIcon className="w-4 h-4 text-mist-400" />{s}</button>)}
          </div>
        )}
      </div>

      {q && <div className="flex gap-2 mt-5 overflow-x-auto">{TABS.map(([k, l]) => <button key={k} className={`chip shrink-0 ${type === k ? 'chip-on' : ''}`} onClick={() => go(q, k)}>{l}</button>)}</div>}

      <div className="mt-7 flex flex-col gap-10">
        {!q && (moods.loading ? <Loading label="Loading genres" /> : moods.data && (
          <section>
            <SectionHead title="Browse all" />
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {moods.data.map((m, i) => (
                <button key={m.params} onClick={() => nav(`/mood/${encodeURIComponent(m.params)}?title=${encodeURIComponent(m.title)}`)}
                  className={`h-24 rounded-2xl bg-gradient-to-br ${colors[i % colors.length]} to-ink-800 p-4 text-left font-bold text-lg hover:scale-[1.02] transition`}>{m.title}<div className="text-xs font-medium text-white/60">{m.group}</div></button>
              ))}
            </div>
          </section>
        ))}
        {q && res.loading && <Loading label="Searching" />}
        {q && res.error && <ErrorBox error={res.error} retry={res.reload} />}
        {q && empty && <Empty icon={<SearchIcon />} title={`No results for “${q}”`} text="Check the spelling, or try fewer or different keywords." />}
        {r && !empty && type === 'all' && <>
          {(r.top.length > 0 || r.songs.length > 0) && (
            <div className="grid lg:grid-cols-[320px_1fr] gap-6">
              {r.top[0] && <section><SectionHead title="Top result" /><div className="card p-5"><ItemCard item={r.top[0]} /></div></section>}
              {r.songs.length > 0 && <section className={r.top[0] ? '' : 'lg:col-span-2'}><SectionHead title="Songs" onMore={() => go(q, 'songs')} /><TrackList tracks={r.songs.slice(0, 6)} context={`Search: ${q}`} header={false} /></section>}
            </div>
          )}
          {r.artists.length > 0 && <section><SectionHead title="Artists" onMore={() => go(q, 'artists')} /><Row items={r.artists} /></section>}
          {r.albums.length > 0 && <section><SectionHead title="Albums" onMore={() => go(q, 'albums')} /><Row items={r.albums} /></section>}
          {r.playlists.length > 0 && <section><SectionHead title="Playlists" onMore={() => go(q, 'playlists')} /><Row items={r.playlists} /></section>}
        </>}
        {r && !empty && type === 'songs' && <TrackList tracks={(r.songs.length ? r.songs : r.top.filter(isTrack)) as Track[]} context={`Search: ${q}`} />}
        {r && !empty && ['artists', 'albums', 'playlists'].includes(type) && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-5 [&>*]:w-auto">{(r as any)[type].map((c: any) => <ItemCard key={c.id} item={c} />)}</div>
        )}
      </div>
    </div>
  )
}
