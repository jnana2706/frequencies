import { create } from 'zustand'
import { api } from '../lib/api'
import type { Track } from '../lib/types'
import { engine } from '../player/engine'
import { useAuth } from './auth'
import { useLibrary } from './library'
import { toast } from './toast'
import { artistsText } from '../lib/format'

type Repeat = 'off' | 'all' | 'one'
type S = {
  queue: Track[]; original: Track[]; index: number; status: 'idle' | 'loading' | 'playing' | 'paused' | 'error'
  pos: number; dur: number; volume: number; muted: boolean; shuffle: boolean; repeat: Repeat
  expanded: boolean; error: string | null; context: string | null
  playList: (tracks: Track[], start?: number, context?: string) => void
  playTrack: (t: Track, context?: string) => void
  toggle: () => void; next: (auto?: boolean) => void; prev: () => void; seek: (s: number) => void
  setVolume: (v: number) => void; toggleMute: () => void; toggleShuffle: () => void; cycleRepeat: () => void
  addNext: (t: Track) => void; addToQueue: (t: Track) => void; removeAt: (i: number) => void; jump: (i: number) => void
  setExpanded: (b: boolean) => void; current: () => Track | null
}

const saved = (() => { try { return JSON.parse(localStorage.getItem('freq.player') || '{}') } catch { return {} } })()
const shuffled = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }

export const usePlayer = create<S>((set, get) => ({
  queue: saved.queue || [], original: saved.queue || [], index: saved.index ?? 0, status: 'idle', pos: 0, dur: 0,
  volume: saved.volume ?? 0.8, muted: false, shuffle: !!saved.shuffle, repeat: saved.repeat || 'off', expanded: false, error: null, context: null,
  current: () => get().queue[get().index] || null,
  playList: (tracks, start = 0, context) => {
    if (!useAuth.getState().requireAuth('Sign in to listen. Browsing stays free for everyone.')) return
    const playable = tracks.filter(t => t.playable !== false)
    if (!playable.length) { toast('Nothing playable here', 'info'); return }
    const first = tracks[start] && tracks[start].playable !== false ? tracks[start] : playable[0]
    let q = playable, idx = q.indexOf(first)
    if (get().shuffle) { q = [first, ...shuffled(playable.filter(t => t !== first))]; idx = 0 }
    set({ queue: q, original: playable, index: idx, context: context || null, error: null })
    startCurrent()
  },
  playTrack: (t, context) => {
    if (!useAuth.getState().requireAuth('Sign in to listen. Browsing stays free for everyone.')) return
    set({ queue: [t], original: [t], index: 0, context: context || null, error: null })
    startCurrent()
    if (t.source === 'youtube' && t.videoId) {
      api<Track[]>(`/api/catalog/up-next/${t.videoId}?hint=${encodeURIComponent(artistsText(t.artists))}`).then(more => {
        if (get().queue[0]?.id !== t.id) return
        const rest = more.filter(m => m.id !== t.id).slice(0, 25)
        set({ queue: [t, ...rest], original: [t, ...rest] })
      }).catch(() => {})
    }
  },
  toggle: () => {
    const s = get()
    if (!s.current()) return
    if (s.status === 'idle' || s.status === 'error') { startCurrent(); return }
    s.status === 'playing' ? engine.pause() : engine.play()
  },
  next: (auto = false) => {
    const s = get()
    if (auto && s.repeat === 'one') { engine.seek(0); engine.play(); return }
    if (s.index < s.queue.length - 1) { set({ index: s.index + 1 }); startCurrent() }
    else if (s.repeat === 'all' && s.queue.length) { set({ index: 0 }); startCurrent() }
    else if (auto) { set({ status: 'paused' }) }
  },
  prev: () => {
    const s = get()
    if (s.pos > 3 || s.index === 0) { engine.seek(0); return }
    set({ index: s.index - 1 }); startCurrent()
  },
  seek: sec => { engine.seek(sec); set({ pos: sec }) },
  setVolume: v => { engine.setVolume(v); set({ volume: v, muted: v === 0 }); persist() },
  toggleMute: () => { const m = !get().muted; engine.setVolume(m ? 0 : get().volume || 0.8); set({ muted: m }) },
  toggleShuffle: () => {
    const s = get(), cur = s.current(), sh = !s.shuffle
    if (!cur) { set({ shuffle: sh }); persist(); return }
    if (sh) { const rest = shuffled(s.queue.filter((_, i) => i !== s.index)); set({ shuffle: true, original: s.queue, queue: [cur, ...rest], index: 0 }) }
    else { const q = s.original.length ? s.original : s.queue; set({ shuffle: false, queue: q, index: Math.max(0, q.findIndex(t => t.id === cur.id)) }) }
    persist()
  },
  cycleRepeat: () => { const r = get().repeat; set({ repeat: r === 'off' ? 'all' : r === 'all' ? 'one' : 'off' }); persist() },
  addNext: t => { const s = get(); if (!s.current()) return get().playTrack(t); const q = [...s.queue]; q.splice(s.index + 1, 0, t); set({ queue: q }); toast('Playing next'); persist() },
  addToQueue: t => { const s = get(); if (!s.current()) return get().playTrack(t); set({ queue: [...s.queue, t] }); toast('Added to queue'); persist() },
  removeAt: i => { const s = get(); if (i === s.index) return; const q = s.queue.filter((_, j) => j !== i); set({ queue: q, index: i < s.index ? s.index - 1 : s.index }); persist() },
  jump: i => { set({ index: i }); startCurrent() },
  setExpanded: b => set({ expanded: b }),
}))

function persist() {
  const s = usePlayer.getState()
  localStorage.setItem('freq.player', JSON.stringify({ queue: s.queue.slice(0, 200), index: s.index, volume: s.volume, shuffle: s.shuffle, repeat: s.repeat }))
}

let lastLogged = ''
function startCurrent() {
  const s = usePlayer.getState(), t = s.current()
  if (!t) return
  usePlayer.setState({ status: 'loading', pos: 0, dur: t.duration || 0, error: null })
  engine.load(t, true)
  if (lastLogged !== t.id + s.index) { lastLogged = t.id + s.index; useLibrary.getState().addHistory(t) }
  persist()
  updateMediaSession(t)
}

let skipTimer: number | null = null
export function wireEngine(el: HTMLElement) {
  engine.attach(el, {
    onState: st => {
      if (st === 'ended') { usePlayer.getState().next(true); return }
      usePlayer.setState({ status: st })
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = st === 'playing' ? 'playing' : 'paused'
    },
    onTime: (pos, dur) => usePlayer.setState(s => ({ pos, dur: dur || s.dur })),
    onError: msg => {
      const s = usePlayer.getState()
      usePlayer.setState({ status: 'error', error: msg })
      toast(`${msg}. Skipping.`, 'err')
      if (skipTimer) clearTimeout(skipTimer)
      if (s.index < s.queue.length - 1) skipTimer = window.setTimeout(() => usePlayer.getState().next(), 1500)
    },
  })
  engine.setVolume(usePlayer.getState().volume)
  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession
    ms.setActionHandler('play', () => engine.play())
    ms.setActionHandler('pause', () => engine.pause())
    ms.setActionHandler('nexttrack', () => usePlayer.getState().next())
    ms.setActionHandler('previoustrack', () => usePlayer.getState().prev())
    try { ms.setActionHandler('seekto', d => d.seekTime != null && usePlayer.getState().seek(d.seekTime)) } catch { /* */ }
  }
}

function updateMediaSession(t: Track) {
  if (!('mediaSession' in navigator)) return
  navigator.mediaSession.metadata = new MediaMetadata({
    title: t.title, artist: artistsText(t.artists), album: t.album?.name || 'Frequencies',
    artwork: t.thumbnail ? [{ src: t.thumbnail, sizes: '512x512' }] : [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  })
}
