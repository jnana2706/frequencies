import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Heart, ListMusic, Maximize2, MicVocal, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX, X } from 'lucide-react'
import { usePlayer, wireEngine } from '../store/player'
import { useLibrary } from '../store/library'
import { Art, Spinner } from './ui'
import { artistsText, fmtTime } from '../lib/format'
import { api } from '../lib/api'
import { Link } from 'react-router-dom'

function Seek({ big = false }: { big?: boolean }) {
  const pos = usePlayer(s => s.pos), dur = usePlayer(s => s.dur), seek = usePlayer(s => s.seek)
  const [drag, setDrag] = useState<number | null>(null)
  const v = drag ?? pos, p = dur ? (v / dur) * 100 : 0
  return (
    <div className={`flex items-center gap-3 w-full ${big ? 'text-sm' : 'text-xs'} text-mist-400 tabular-nums`}>
      <span className="w-10 text-right">{fmtTime(v)}</span>
      <input aria-label="Seek" type="range" min={0} max={dur || 0} step={0.5} value={v} className="range flex-1" style={{ ['--p' as any]: `${p}%` }}
        onChange={e => setDrag(+e.target.value)} onMouseUp={() => { if (drag != null) seek(drag); setDrag(null) }} onTouchEnd={() => { if (drag != null) seek(drag); setDrag(null) }}
        onKeyUp={() => { if (drag != null) seek(drag); setDrag(null) }} />
      <span className="w-10">{fmtTime(dur)}</span>
    </div>
  )
}

function Controls({ big = false }: { big?: boolean }) {
  const s = usePlayer()
  const sz = big ? 'w-16 h-16' : 'w-11 h-11'
  return (
    <div className={`flex items-center ${big ? 'gap-6' : 'gap-3 md:gap-5'}`}>
      <button aria-label="Shuffle" className={`btn-icon ${s.shuffle ? 'text-emerald-400' : ''}`} onClick={s.toggleShuffle}><Shuffle className="w-5 h-5" /></button>
      <button aria-label="Previous" className="btn-icon" onClick={s.prev}><SkipBack className="w-6 h-6 fill-current" /></button>
      <button aria-label={s.status === 'playing' ? 'Pause' : 'Play'} onClick={s.toggle} className={`${sz} rounded-full bg-emerald-500 text-ink-950 flex items-center justify-center shadow-glow hover:scale-105 transition`}>
        {s.status === 'loading' ? <Spinner className="w-6 h-6 !text-ink-950" /> : s.status === 'playing' ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-0.5" />}
      </button>
      <button aria-label="Next" className="btn-icon" onClick={() => s.next()}><SkipForward className="w-6 h-6 fill-current" /></button>
      <button aria-label={`Repeat ${s.repeat}`} className={`btn-icon ${s.repeat !== 'off' ? 'text-emerald-400' : ''}`} onClick={s.cycleRepeat}>{s.repeat === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}</button>
    </div>
  )
}

function Volume() {
  const volume = usePlayer(s => s.volume), muted = usePlayer(s => s.muted)
  const V = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2
  const v = muted ? 0 : volume
  return (
    <div className="flex items-center gap-2 w-36">
      <button aria-label="Mute" className="btn-icon w-9 h-9" onClick={() => usePlayer.getState().toggleMute()}><V className="w-5 h-5" /></button>
      <input aria-label="Volume" type="range" min={0} max={1} step={0.01} value={v} className="range flex-1" style={{ ['--p' as any]: `${v * 100}%` }} onChange={e => usePlayer.getState().setVolume(+e.target.value)} />
    </div>
  )
}

/** One persistent host for the YouTube iframe. It tracks the visible "video slot"
 *  (mini player or expanded player) so the iframe is never hidden (YouTube embed policy)
 *  and never re-created, so playback continues across navigation. */
export function VideoHost() {
  const ref = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null)
  const cur = usePlayer(s => s.queue[s.index]), expanded = usePlayer(s => s.expanded)
  useEffect(() => { ref.current && wireEngine(ref.current) }, [])
  useEffect(() => {
    let raf = 0
    const place = () => {
      const slot = document.querySelector<HTMLElement>(expanded ? '[data-video-slot="expanded"]' : '[data-video-slot="mini"]')
      const el = box.current
      if (el) {
        if (slot) {
          const r = slot.getBoundingClientRect()
          Object.assign(el.style, { top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, height: `${r.height}px`, opacity: '1', pointerEvents: 'auto' })
        } else Object.assign(el.style, { opacity: '0', pointerEvents: 'none' })
      }
      raf = requestAnimationFrame(place)
    }
    raf = requestAnimationFrame(place)
    return () => cancelAnimationFrame(raf)
  }, [expanded])
  const yt = cur?.source === 'youtube'
  return (
    <div ref={box} style={{ opacity: 0 }} className={`fixed ${expanded ? 'z-[61] rounded-2xl' : 'z-[51] rounded-lg'} overflow-hidden bg-black ${yt ? '' : '!opacity-0 !pointer-events-none'}`}>
      <div ref={ref} className="w-full h-full [&_iframe]:w-full [&_iframe]:h-full" />
    </div>
  )
}

export function PlayerBar() {
  const cur = usePlayer(s => s.queue[s.index]), setExpanded = usePlayer(s => s.setExpanded), status = usePlayer(s => s.status)
  const liked = useLibrary(s => (cur ? s.likes.has(cur.id) : false))
  const pos = usePlayer(s => s.pos), dur = usePlayer(s => s.dur)
  if (!cur) return null
  return (
    <div className="fixed z-50 inset-x-0 bottom-16 lg:bottom-0 lg:px-0">
      <div className="lg:hidden h-0.5 bg-white/10"><div className="h-full bg-emerald-500" style={{ width: `${dur ? (pos / dur) * 100 : 0}%` }} /></div>
      <div className="bg-ink-900/95 backdrop-blur-md border-t border-white/5 h-[72px] lg:h-[88px] px-3 lg:px-5 flex items-center gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1 lg:flex-none lg:w-[30%]" onClick={() => window.innerWidth < 1024 && setExpanded(true)}>
          <div data-video-slot="mini" className="shrink-0 w-[88px] lg:w-[104px] aspect-video">{cur.source === 'upload' && <Art src={null} alt="" className="w-full h-full rounded-lg" />}</div>
          <div className="min-w-0">
            <div className="font-semibold truncate">{cur.title}</div>
            <div className="text-sm text-mist-400 truncate">{artistsText(cur.artists)}</div>
          </div>
          <button aria-label="Like" className={`btn-icon hidden sm:inline-flex ${liked ? 'text-emerald-400' : ''}`} onClick={e => { e.stopPropagation(); useLibrary.getState().toggleLike(cur) }}><Heart className={`w-5 h-5 ${liked ? 'fill-current' : ''}`} /></button>
        </div>
        <div className="lg:hidden flex items-center">
          <button aria-label={status === 'playing' ? 'Pause' : 'Play'} className="w-11 h-11 rounded-full bg-emerald-500 text-ink-950 flex items-center justify-center" onClick={() => usePlayer.getState().toggle()}>
            {status === 'loading' ? <Spinner className="w-5 h-5 !text-ink-950" /> : status === 'playing' ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
          </button>
          <button aria-label="Next" className="btn-icon" onClick={() => usePlayer.getState().next()}><SkipForward className="w-5 h-5 fill-current" /></button>
        </div>
        <div className="hidden lg:flex flex-col items-center gap-1 flex-1 max-w-xl mx-auto"><Controls /><Seek /></div>
        <div className="hidden lg:flex items-center gap-1 w-[30%] justify-end">
          <button aria-label="Queue" className="btn-icon" onClick={() => setExpanded(true)}><ListMusic className="w-5 h-5" /></button>
          <Volume />
          <button aria-label="Expand player" className="btn-icon" onClick={() => setExpanded(true)}><Maximize2 className="w-5 h-5" /></button>
        </div>
      </div>
    </div>
  )
}

export function ExpandedPlayer() {
  const s = usePlayer()
  const cur = s.queue[s.index]
  const [tab, setTab] = useState<'next' | 'lyrics'>('next')
  const [lyrics, setLyrics] = useState<{ text: string | null; source?: string; unavailable?: boolean } | null>(null)
  const liked = useLibrary(st => (cur ? st.likes.has(cur.id) : false))
  useEffect(() => {
    setLyrics(null)
    if (tab === 'lyrics' && cur?.videoId) api(`/api/catalog/lyrics/${cur.videoId}`).then(setLyrics).catch(() => setLyrics({ text: null, unavailable: true }))
  }, [tab, cur?.videoId])
  useEffect(() => {
    if (!s.expanded) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && s.setExpanded(false)
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [s.expanded])
  if (!s.expanded || !cur) return null
  return (
    <div className="fixed inset-0 z-[60] bg-gradient-to-b from-emerald-900/40 via-ink-950 to-ink-950 bg-ink-950 overflow-y-auto safe-t">
      <div className="flex items-center justify-between px-4 md:px-8 h-16">
        <button aria-label="Close player" className="btn-icon" onClick={() => s.setExpanded(false)}><ChevronDown className="w-6 h-6" /></button>
        <div className="text-xs uppercase tracking-[0.2em] text-mist-400">{s.context ? `Playing from ${s.context}` : 'Now playing'}</div>
        <span className="w-10" />
      </div>
      <div className="max-w-6xl mx-auto px-5 md:px-8 grid lg:grid-cols-[1fr_400px] gap-10 pb-16">
        <div className="flex flex-col items-center">
          <div data-video-slot="expanded" className="w-full max-w-[560px] aspect-video mt-6">{cur.source === 'upload' && <Art src={null} alt="" className="w-full h-full rounded-2xl" />}</div>
          <div className="w-full max-w-[560px] mt-8">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="text-2xl md:text-3xl font-bold truncate">{cur.title}</div>
                <div className="text-mist-300 truncate mt-1">{cur.artists.map((a, i) => a.id ? <Link key={i} to={`/artist/${a.id}`} onClick={() => s.setExpanded(false)} className="hover:underline">{a.name}{i < cur.artists.length - 1 ? ', ' : ''}</Link> : <span key={i}>{a.name}</span>)}</div>
              </div>
              <button aria-label="Like" className={`btn-icon w-12 h-12 ${liked ? 'text-emerald-400' : ''}`} onClick={() => useLibrary.getState().toggleLike(cur)}><Heart className={`w-6 h-6 ${liked ? 'fill-current' : ''}`} /></button>
            </div>
            <div className="mt-6"><Seek big /></div>
            <div className="mt-5 flex justify-center"><Controls big /></div>
            <div className="mt-6 hidden md:flex justify-center"><Volume /></div>
            {cur.source === 'youtube' && <p className="text-center text-[11px] text-mist-500 mt-6">Catalogue playback via the official YouTube player. Some tracks are blocked from playing outside YouTube by their rights holders.</p>}
          </div>
        </div>
        <div className="card p-3 lg:mt-6 self-start w-full">
          <div className="flex gap-2 p-1 mb-2">
            <button className={`chip ${tab === 'next' ? 'chip-on' : ''}`} onClick={() => setTab('next')}><ListMusic className="w-4 h-4 inline mr-1.5" />Up Next</button>
            {cur.source === 'youtube' && <button className={`chip ${tab === 'lyrics' ? 'chip-on' : ''}`} onClick={() => setTab('lyrics')}><MicVocal className="w-4 h-4 inline mr-1.5" />Lyrics</button>}
          </div>
          {tab === 'next' ? (
            <div className="max-h-[60vh] overflow-y-auto">
              {s.queue.map((t, i) => (
                <div key={t.id + i} className={`group flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 ${i === s.index ? 'bg-emerald-500/10' : ''} ${i < s.index ? 'opacity-50' : ''}`}>
                  <button className="flex items-center gap-3 min-w-0 flex-1 text-left" onClick={() => s.jump(i)}>
                    <Art src={t.thumbnail} alt="" className="w-11 h-11 rounded-lg shrink-0" />
                    <div className="min-w-0"><div className={`truncate text-sm font-medium ${i === s.index ? 'text-emerald-400' : ''}`}>{t.title}</div><div className="truncate text-xs text-mist-400">{artistsText(t.artists)}</div></div>
                  </button>
                  {i !== s.index && <button aria-label="Remove from queue" className="btn-icon w-8 h-8 opacity-0 group-hover:opacity-100" onClick={() => s.removeAt(i)}><X className="w-4 h-4" /></button>}
                </div>
              ))}
            </div>
          ) : (
            <div className="max-h-[60vh] overflow-y-auto px-2 py-1 whitespace-pre-line text-mist-200 leading-relaxed">
              {!lyrics ? <div className="py-8 flex justify-center"><Spinner /></div> : lyrics.text ? <>{lyrics.text}<div className="text-xs text-mist-500 mt-4">{lyrics.source}</div></> : <div className="text-mist-400 py-6 text-center">{lyrics.unavailable ? 'Lyrics are unavailable right now.' : 'No lyrics for this track.'}</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
