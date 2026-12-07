export type Artist = { id?: string | null; name: string }
export type Track = {
  id: string; source: 'youtube' | 'upload'; videoId?: string; uploadId?: number; title: string
  artists: Artist[]; album?: { id?: string | null; name?: string | null } | null; duration?: number | null
  thumbnail?: string | null; explicit?: boolean; playable?: boolean; entryId?: number; mime?: string
  played_at?: string; liked_at?: string
}
export type Collection = { type: 'playlist' | 'album' | 'artist'; id: string; title: string; subtitle?: string; thumbnail?: string | null }
export type Item = Track | Collection
export const isTrack = (i: Item): i is Track => (i as Track).source !== undefined
export type Section = { title: string; items: Item[] }
export type User = { id: number; email: string; display_name: string; avatar_url?: string | null; role: 'user' | 'admin'; settings: Record<string, any>; created_at: string; has_password: boolean }
export type Playlist = {
  id: number; shareId: string; name: string; description: string; isPublic: boolean; artwork?: string | null
  customArtwork: boolean; trackCount: number; duration: number; owner: { id: number; name: string }; isOwner: boolean
  shareUrl: string; createdAt: string; updatedAt: string; tracks?: Track[]
}
export type SearchResult = { top: Item[]; songs: Track[]; artists: Collection[]; albums: Collection[]; playlists: Collection[] }
