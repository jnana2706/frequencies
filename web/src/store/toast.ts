import { create } from 'zustand'
type Toast = { id: number; text: string; kind: 'ok' | 'err' | 'info' }
type S = { toasts: Toast[]; push: (text: string, kind?: Toast['kind']) => void; drop: (id: number) => void }
export const useToast = create<S>((set, get) => ({
  toasts: [],
  push: (text, kind = 'ok') => { const id = Date.now() + Math.random(); set({ toasts: [...get().toasts, { id, text, kind }] }); setTimeout(() => get().drop(id), 3200) },
  drop: id => set({ toasts: get().toasts.filter(t => t.id !== id) }),
}))
export const toast = (t: string, k?: Toast['kind']) => useToast.getState().push(t, k)
export const toastErr = (e: any) => toast(e?.message || 'Something went wrong', 'err')
