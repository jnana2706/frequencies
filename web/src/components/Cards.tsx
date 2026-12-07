import { Link, useNavigate } from 'react-router-dom'
import { Play } from 'lucide-react'
import type { Collection, Item, Track } from '../lib/types'
import { isTrack } from '../lib/types'
import { Art } from './ui'
import { usePlayer } from '../store/player'
import { artistsText } from '../lib/format'
import { api } from '../lib/api'
import { toastErr } from '../store/toast'

export const hrefFor = (c: Collection) => c.type === 'artist' ? `/artist/${c.id}` : c.type === 'album' ? `/album/${c.id}` : `/playlist/${c.id}`

export function CollectionCard({ c }: { c: Collection }) {
  const nav = useNavigate()
  const playList = usePlayer(s => s.playList)
  const quickPlay = async (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation()
    try {
      const path = c.type === 'album' ? `/api/catalog/album/${c.id}` : c.type === 'playlist' ? `/api/catalog/playlist/${c.id}?limit=100` : `/api/catalog/artist/${c.id}`
      const d = await api<any>(path)
      playList(d.tracks || d.songs || [], 0, c.title)
    } catch (err) { toastErr(err) }
  }
  return (
    <Link to={hrefFor(c)} className="group w-40 md:w-44 shrink-0 snap-start" onClick={e => { e.preventDefault(); nav(hrefFor(c)) }}>
      <div className="relative">
        <Art src={c.thumbnail} alt={c.title} round={c.type === 'artist'} className="w-full aspect-square shadow-lg" />
        <button aria-label={`Play ${c.title}`} onClick={quickPlay}
          className="absolute right-2 bottom-2 w-11 h-11 rounded-full bg-emerald-500 text-ink-950 flex items-center justify-center shadow-glow opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 focus:opacity-100 transition md:flex max-md:opacity-100 max-md:translate-y-0 max-md:w-9 max-md:h-9">
          <Play className="w-5 h-5 fill-current ml-0.5" />
        </button>
      </div>
      <div className={`mt-2.5 font-semibold text-[15px] truncate ${c.type === 'artist' ? 'text-center' : ''}`}>{c.title}</div>
      <div className={`text-sm text-mist-400 truncate ${c.type === 'artist' ? 'text-center' : ''}`}>{c.type === 'artist' ? 'Artist' : c.subtitle || (c.type === 'album' ? 'Album' : 'Playlist')}</div>
    </Link>
  )
}

export function TrackCard({ t, list }: { t: Track; list?: Track[] }) {
  const playList = usePlayer(s => s.playList), playTrack = usePlayer(s => s.playTrack)
  return (
    <button className="group w-40 md:w-44 shrink-0 text-left snap-start" onClick={() => (list ? playList(list, list.indexOf(t)) : playTrack(t))}>
      <div className="relative">
        <Art src={t.thumbnail} alt={t.title} className="w-full aspect-square shadow-lg" />
        <span className="absolute right-2 bottom-2 w-10 h-10 rounded-full bg-emerald-500 text-ink-950 flex items-center justify-center opacity-0 group-hover:opacity-100 transition"><Play className="w-5 h-5 fill-current ml-0.5" /></span>
      </div>
      <div className="mt-2.5 font-semibold text-[15px] truncate">{t.title}</div>
      <div className="text-sm text-mist-400 truncate">{artistsText(t.artists)}</div>
    </button>
  )
}

export function ItemCard({ item, list }: { item: Item; list?: Track[] }) {
  return isTrack(item) ? <TrackCard t={item} list={list} /> : <CollectionCard c={item} />
}

export function Row({ items }: { items: Item[] }) {
  const tracks = items.filter(isTrack) as Track[]
  return <div className="scroll-row">{items.map(i => <ItemCard key={(isTrack(i) ? i.id : i.type + i.id)} item={i} list={tracks.length > 1 ? tracks : undefined} />)}</div>
}
