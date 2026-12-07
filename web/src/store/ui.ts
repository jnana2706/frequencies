import { create } from 'zustand'
import type { Track } from '../lib/types'
type S = { addTarget: Track[] | null; openAdd: (t: Track[]) => void; closeAdd: () => void; createOpen: boolean; setCreate: (b: boolean) => void }
export const useUI = create<S>(set => ({
  addTarget: null, openAdd: t => set({ addTarget: t }), closeAdd: () => set({ addTarget: null }),
  createOpen: false, setCreate: b => set({ createOpen: b }),
}))
