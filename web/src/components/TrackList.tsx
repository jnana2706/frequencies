import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, Clock3, Disc3, Heart, ListEnd, ListPlus, ListStart, MoreHorizontal, Pause, Play, Share2, Trash2, Upload, User2 } from 'lucide-react'
import type { Track } from '../lib/types'
import { usePlayer } from '../store/player'
import { useLibrary } from '../store/library'
import { useUI } from '../store/ui'
import { useAuth } from '../store/auth'
import { Art } from './ui'
import { artistsText, fmtTime } from '../lib/format'
import { shareLink } from '../lib/native'
import { toast } from '../store/toast'

type Extra = { label: string; icon: any; onClick: () => void; danger?: boolean }

export function TrackMenu({ t, extra = [], onClose }: { t: Track; extra?: Extra[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const { addNext, addToQueue } = usePlayer.getState()
  const liked = useLibrary(s => s.likes.has(t.id))
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose()
    setTimeout(() => document.addEventListener('click', h)); return () => document.removeEventListener('click', h)
  }, [onClose])
  const items: Extra[] = [
    { label: 'Play next', icon: ListStart, onClick: () => addNext(t) },
    { label: 'Add to queue', icon: ListEnd, onClick: () => addToQueue(t) },
    { label: 'Add to playlist', icon: ListPlus, onClick: () => useAuth.getState().requireAuth('Sign in to build playlists.') && useUI.getState().openAdd([t]) },
    { label: liked ? 'Remove from Liked Songs' : 'Save to Liked Songs', icon: Heart, onClick: () => useLibrary.getState().toggleLike(t) },
    ...(t.source === 'youtube' ? [{ label: 'Share song', icon: Share2, onClick: async () => { const r = await shareLink(t.title, `https://music.youtube.com/watch?v=${t.videoId}`, `${t.title} by ${artistsText(t.artists)}`); if (r === 'copied') toast('Link copied') } }] : []),
    ...extra,
  ]
  return (
    <div ref={ref} className="absolute right-2 top-11 z-40 w-60 rounded-2xl bg-ink-700 border border-white/10 p-1.5 shadow-2xl">
      {items.map(i => (
        <button key={i.label} onClick={() => { i.onClick(); onClose() }} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm hover:bg-white/5 ${i.danger ? 'text-red-400' : ''}`}>
          <i.icon className="w-4 h-4" />{i.label}
        </button>
      ))}
      {t.artists[0]?.id && <Link to={`/artist/${t.artists[0].id}`} onClick={onClose} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm hover:bg-white/5"><User2 className="w-4 h-4" />Go to artist</Link>}
      {t.album?.id && <Link to={`/album/${t.album.id}`} onClick={onClose} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm hover:bg-white/5"><Disc3 className="w-4 h-4" />Go to album</Link>}
    </div>
  )
}

export function TrackRow({ t, i, list, context, extra, showArt = true, onMove }: {
  t: Track; i: number; list: Track[]; context?: string; extra?: Extra[]; showArt?: boolean; onMove?: (dir: -1 | 1) => void
}) {
  const [menu, setMenu] = useState(false)
  const cur = usePlayer(s => s.queue[s.index]?.id), status = usePlayer(s => s.status)
  const liked = useLibrary(s => s.likes.has(t.id))
  const active = cur === t.id
  const unplayable = t.playable === false
  return (
    <div className={`group relative grid grid-cols-[28px_1fr_auto] md:grid-cols-[36px_1fr_1fr_auto] items-center gap-3 px-2 md:px-3 py-2 rounded-xl hover:bg-white/[0.04] ${active ? 'bg-emerald-500/[0.06]' : ''} ${unplayable ? 'opacity-50' : ''}`}
      onDoubleClick={() => !unplayable && usePlayer.getState().playList(list, i, context)}>
      <button aria-label={`Play ${t.title}`} disabled={unplayable} className="text-mist-400 text-sm tabular-nums w-7 flex justify-center"
        onClick={() => active ? usePlayer.getState().toggle() : usePlayer.getState().playList(list, i, context)}>
        <span className="group-hover:hidden">{active && status === 'playing' ? <span className="text-emerald-400">♪</span> : i + 1}</span>
        <span className="hidden group-hover:inline">{active && status === 'playing' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}</span>
      </button>
      <div className="flex items-center gap-3 min-w-0">
        {showArt && <Art src={t.thumbnail} alt="" className="w-11 h-11 shrink-0 rounded-lg" />}
        <div className="min-w-0">
          <div className={`truncate font-medium ${active ? 'text-emerald-400' : ''}`}>{t.title}</div>
          <div className="truncate text-sm text-mist-400 flex items-center gap-1.5">
            {t.source === 'upload' && <span title="Your upload" className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider bg-white/10 rounded px-1.5 py-0.5"><Upload className="w-3 h-3" />Upload</span>}
            {t.explicit && <span className="text-[10px] bg-white/20 rounded px-1">E</span>}
            {artistsText(t.artists)}
          </div>
        </div>
      </div>
      <div className="hidden md:block truncate text-sm text-mist-400">{t.album?.name || ''}</div>
      <div className="flex items-center gap-1">
        {onMove && <>
          <button className="btn-icon w-8 h-8 hidden md:inline-flex" aria-label="Move up" onClick={() => onMove(-1)}><ArrowUp className="w-4 h-4" /></button>
          <button className="btn-icon w-8 h-8 hidden md:inline-flex" aria-label="Move down" onClick={() => onMove(1)}><ArrowDown className="w-4 h-4" /></button>
        </>}
        <button aria-label={liked ? 'Unlike' : 'Like'} className={`btn-icon w-9 h-9 ${liked ? 'text-emerald-400' : 'md:opacity-0 group-hover:opacity-100'}`} onClick={() => useLibrary.getState().toggleLike(t)}>
          <Heart className={`w-[18px] h-[18px] ${liked ? 'fill-current' : ''}`} />
        </button>
        <span className="hidden sm:block text-sm text-mist-400 tabular-nums w-12 text-right">{fmtTime(t.duration)}</span>
        <button aria-label="More" className="btn-icon w-9 h-9" onClick={() => setMenu(m => !m)}><MoreHorizontal className="w-5 h-5" /></button>
      </div>
      {menu && <TrackMenu t={t} extra={extra} onClose={() => setMenu(false)} />}
    </div>
  )
}

export function TrackList({ tracks, context, extraFor, showArt = true, onMove, header = true }: {
  tracks: Track[]; context?: string; extraFor?: (t: Track, i: number) => Extra[]; showArt?: boolean; onMove?: (i: number, dir: -1 | 1) => void; header?: boolean
}) {
  return (
    <div>
      {header && <div className="hidden md:grid grid-cols-[36px_1fr_1fr_auto] gap-3 px-3 pb-2 mb-1 border-b border-white/5 text-xs uppercase tracking-wider text-mist-500">
        <span className="text-center">#</span><span>Title</span><span>Album</span><span className="flex justify-end pr-12"><Clock3 className="w-4 h-4" /></span>
      </div>}
      {tracks.map((t, i) => <TrackRow key={(t.entryId ?? '') + t.id + i} t={t} i={i} list={tracks} context={context} showArt={showArt}
        extra={extraFor?.(t, i)} onMove={onMove ? d => onMove(i, d) : undefined} />)}
    </div>
  )
}
export { Trash2 }
