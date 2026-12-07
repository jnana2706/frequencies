import { ReactNode, useEffect, useState } from 'react'
import { AlertTriangle, Loader2, Music2, WifiOff, X } from 'lucide-react'
import { useToast } from '../store/toast'

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg viewBox="0 0 32 32" className={small ? 'w-7 h-7' : 'w-9 h-9'} aria-hidden>
        {[[4, 12, 8], [10, 6, 20], [16, 2, 28], [22, 8, 16], [28, 12, 8]].map(([x, y, h], i) => (
          <rect key={i} x={x - 1.6} y={y} width="3.2" height={h} rx="1.6" fill="#1ed760" />
        ))}
      </svg>
      <div className="leading-tight">
        <div className={`${small ? 'text-lg' : 'text-[22px]'} font-extrabold tracking-tight text-white`}>Frequencies</div>
        {!small && <div className="text-[10.5px] text-mist-400 whitespace-nowrap">Play. Discover. Feel the Music.</div>}
      </div>
    </div>
  )
}

export const Spinner = ({ className = '' }: { className?: string }) => <Loader2 className={`animate-spin text-emerald-500 ${className}`} />

export function Loading({ label = 'Loading' }: { label?: string }) {
  return <div className="flex items-center justify-center gap-3 py-16 text-mist-400"><Spinner className="w-6 h-6" />{label}…</div>
}

export function Skeleton({ className = '' }: { className?: string }) { return <div className={`animate-pulse rounded-xl bg-white/[0.05] ${className}`} /> }

export function RowSkeleton({ n = 6 }: { n?: number }) {
  return <div className="scroll-row">{Array.from({ length: n }).map((_, i) => <div key={i} className="w-40 md:w-44 shrink-0"><Skeleton className="aspect-square" /><Skeleton className="h-4 mt-3 w-3/4" /><Skeleton className="h-3 mt-2 w-1/2" /></div>)}</div>
}

export function Empty({ title, text, action, icon }: { title: string; text?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center text-center px-6 py-12 gap-3">
      <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">{icon || <Music2 />}</div>
      <div className="font-semibold text-lg">{title}</div>
      {text && <p className="text-mist-400 max-w-md">{text}</p>}
      {action}
    </div>
  )
}

export function ErrorBox({ error, retry }: { error: any; retry?: () => void }) {
  const offline = error?.status === 0 && !navigator.onLine
  return (
    <div className="card flex flex-col items-center text-center px-6 py-10 gap-3">
      <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-red-400 flex items-center justify-center">{offline ? <WifiOff /> : <AlertTriangle />}</div>
      <div className="font-semibold">{offline ? "You're offline" : 'Something went wrong'}</div>
      <p className="text-mist-400 text-sm max-w-md">{offline ? 'Reconnect to browse and stream music.' : error?.message || String(error)}</p>
      {retry && <button className="btn-ghost h-10" onClick={retry}>Try again</button>}
    </div>
  )
}

export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-label={title} className={`w-full ${wide ? 'md:max-w-2xl' : 'md:max-w-md'} bg-ink-850 border border-white/10 rounded-t-3xl md:rounded-3xl p-5 md:p-6 max-h-[88vh] overflow-y-auto safe-b`} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4"><h2 className="text-lg font-bold">{title}</h2><button className="btn-icon" aria-label="Close" onClick={onClose}><X className="w-5 h-5" /></button></div>
        {children}
      </div>
    </div>
  )
}

export function Toasts() {
  const toasts = useToast(s => s.toasts)
  return (
    <div className="fixed z-[90] left-1/2 -translate-x-1/2 bottom-40 md:bottom-28 flex flex-col gap-2 items-center pointer-events-none">
      {toasts.map(t => (
        <div key={t.id} className={`pointer-events-auto px-4 py-2.5 rounded-full text-sm font-medium shadow-lg ${t.kind === 'err' ? 'bg-red-500 text-white' : t.kind === 'info' ? 'bg-ink-600 text-white' : 'bg-white text-ink-950'}`}>{t.text}</div>
      ))}
    </div>
  )
}

export function Art({ src, alt, className = '', round = false }: { src?: string | null; alt: string; className?: string; round?: boolean }) {
  const [bad, setBad] = useState(false)
  useEffect(() => setBad(false), [src])
  return src && !bad ? (
    <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className={`object-cover bg-ink-700 text-transparent ${round ? 'rounded-full' : 'rounded-xl'} ${className}`} />
  ) : (
    <div className={`flex items-center justify-center bg-gradient-to-br from-emerald-700/50 to-ink-700 text-emerald-300 ${round ? 'rounded-full' : 'rounded-xl'} ${className}`}><Music2 className="w-1/3 h-1/3" /></div>
  )
}

export function SectionHead({ title, to, onMore }: { title: string; to?: string; onMore?: () => void }) {
  return (
    <div className="flex items-end justify-between mb-3">
      <h2 className="h-title flex items-center gap-3"><span className="w-1 h-6 rounded bg-emerald-500" />{title}</h2>
      {to && <a href={to} className="text-sm text-mist-300 hover:text-white">See all →</a>}
      {onMore && <button onClick={onMore} className="text-sm text-mist-300 hover:text-white">See all →</button>}
    </div>
  )
}
