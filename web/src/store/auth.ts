import { create } from 'zustand'
import { api, tokenStore } from '../lib/api'
import type { User } from '../lib/types'

type S = {
  user: User | null; ready: boolean; config: { googleClientId?: string | null; emailRecovery?: boolean; maxUploadMb?: number }
  init: () => Promise<void>; setSession: (token: string, user: User) => void; logout: (everywhere?: boolean) => Promise<void>
  setUser: (u: User) => void; signInPrompt: string | null; requireAuth: (why: string) => boolean; closePrompt: () => void
}
export const useAuth = create<S>((set, get) => ({
  user: null, ready: false, config: {}, signInPrompt: null,
  init: async () => {
    api('/api/config').then(c => set({ config: c })).catch(() => {})
    if (tokenStore.get()) {
      try { set({ user: await api<User>('/api/auth/me') }) } catch (e: any) { if (e.status === 401) tokenStore.set(null) }
    }
    set({ ready: true })
  },
  setSession: (token, user) => { tokenStore.set(token); set({ user, signInPrompt: null }) },
  setUser: user => set({ user }),
  logout: async (everywhere = false) => {
    if (everywhere) { try { await api('/api/auth/logout', { method: 'POST' }) } catch { /* */ } }
    tokenStore.set(null); set({ user: null })
  },
  requireAuth: why => { if (get().user) return true; set({ signInPrompt: why }); return false },
  closePrompt: () => set({ signInPrompt: null }),
}))
window.addEventListener('freq:unauthorized', () => { tokenStore.set(null); useAuth.setState({ user: null }) })
