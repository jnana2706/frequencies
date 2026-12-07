import { create } from 'zustand'
import { api } from '../lib/api'
import type { Playlist, Track } from '../lib/types'
import { toast, toastErr } from './toast'
import { useAuth } from './auth'

const slim = (t: Track) => ({ id: t.id, source: t.source, videoId: t.videoId, title: t.title, artists: t.artists, album: t.album || null, duration: t.duration ?? null, thumbnail: t.thumbnail || null, explicit: !!t.explicit })

type S = {
  likes: Set<string>; playlists: Playlist[]; loaded: boolean
  load: () => Promise<void>; reset: () => void
  toggleLike: (t: Track) => Promise<void>
  refreshPlaylists: () => Promise<void>
  createPlaylist: (name: string, description?: string, isPublic?: boolean) => Promise<Playlist>
  addToPlaylist: (shareId: string, tracks: Track[]) => Promise<void>
  addHistory: (t: Track) => void
}
export const useLibrary = create<S>((set, get) => ({
  likes: new Set(), playlists: [], loaded: false,
  load: async () => {
    try {
      const [ids, pls] = await Promise.all([api<string[]>('/api/library/likes/ids'), api<Playlist[]>('/api/playlists')])
      set({ likes: new Set(ids), playlists: pls, loaded: true })
    } catch { /* signed out */ }
  },
  reset: () => set({ likes: new Set(), playlists: [], loaded: false }),
  toggleLike: async t => {
    if (!useAuth.getState().requireAuth('Sign in to like songs and build your library.')) return
    const liked = get().likes.has(t.id), next = new Set(get().likes)
    liked ? next.delete(t.id) : next.add(t.id); set({ likes: next })
    try {
      if (liked) await api(`/api/library/likes/${encodeURIComponent(t.id)}`, { method: 'DELETE' })
      else await api('/api/library/likes', { body: slim(t) })
      toast(liked ? 'Removed from Liked Songs' : 'Added to Liked Songs')
    } catch (e) { const r = new Set(get().likes); liked ? r.add(t.id) : r.delete(t.id); set({ likes: r }); toastErr(e) }
  },
  refreshPlaylists: async () => { try { set({ playlists: await api('/api/playlists') }) } catch { /* */ } },
  createPlaylist: async (name, description = '', isPublic = false) => {
    const p = await api<Playlist>('/api/playlists', { body: { name, description, isPublic } })
    set({ playlists: [p, ...get().playlists] }); return p
  },
  addToPlaylist: async (shareId, tracks) => {
    try {
      const r = await api<{ added: number; playlist: Playlist }>(`/api/playlists/${shareId}/tracks`, { body: { tracks: tracks.map(slim) } })
      set({ playlists: get().playlists.map(p => (p.shareId === shareId ? r.playlist : p)) })
      toast(r.added ? `Added to ${r.playlist.name}` : `Already in ${r.playlist.name}`, r.added ? 'ok' : 'info')
    } catch (e) { toastErr(e) }
  },
  addHistory: t => { if (useAuth.getState().user) api('/api/library/history', { body: slim(t) }).catch(() => {}) },
}))
export { slim }
