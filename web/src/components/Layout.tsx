import { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Album, Compass, Heart, History, Home, Library, ListMusic, LogOut, Mic2, ScanLine, Search, Settings, Shield, Upload, User, WifiOff } from 'lucide-react'
import { Logo } from './ui'
import { useAuth } from '../store/auth'
import { useLibrary } from '../store/library'

const main = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/discover', label: 'Discover', icon: Compass },
  { to: '/library', label: 'Your Library', icon: Library },
  { to: '/playlists', label: 'Playlists', icon: ListMusic },
  { to: '/liked', label: 'Liked Songs', icon: Heart },
  { to: '/artists', label: 'Artists', icon: Mic2 },
  { to: '/albums', label: 'Albums', icon: Album },
  { to: '/upload', label: 'Upload Music', icon: Upload },
  { to: '/history', label: 'Recently Played', icon: History },
]

const linkCls = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3.5 h-11 px-4 rounded-full text-[15px] transition ${isActive ? 'bg-gradient-to-r from-emerald-600/90 to-emerald-700/60 text-white font-semibold shadow-glow' : 'text-mist-300 hover:text-white hover:bg-white/5'}`

export function Sidebar() {
  const user = useAuth(s => s.user)
  const nav = useNavigate()
  return (
    <aside className="hidden lg:flex flex-col w-[248px] shrink-0 h-full border-r border-white/5 bg-gradient-to-b from-ink-900 to-ink-950 px-4 pt-6 pb-32 overflow-y-auto">
      <div className="px-2 mb-7"><Logo /></div>
      <nav className="flex flex-col gap-1">{main.map(m => <NavLink key={m.to} to={m.to} end={m.to === '/'} className={linkCls}><m.icon className="w-5 h-5" />{m.label}</NavLink>)}</nav>
      <div className="h-px bg-white/5 my-5" />
      <nav className="flex flex-col gap-1">
        <NavLink to="/scan" className={linkCls}><ScanLine className="w-5 h-5" />Scan a Code</NavLink>
        <NavLink to="/settings" className={linkCls}><Settings className="w-5 h-5" />Settings</NavLink>
        <NavLink to="/profile" className={linkCls}><User className="w-5 h-5" />Profile</NavLink>
        {user?.role === 'admin' && <NavLink to="/admin" className={linkCls}><Shield className="w-5 h-5" />Admin</NavLink>}
        {user ? <button className={linkCls({ isActive: false })} onClick={async () => { await useAuth.getState().logout(); useLibrary.getState().reset(); nav('/') }}><LogOut className="w-5 h-5" />Sign Out</button>
          : <NavLink to="/login" className={linkCls}><LogOut className="w-5 h-5 rotate-180" />Sign In</NavLink>}
      </nav>
      <div className="mt-auto pt-8 px-3 text-sm italic text-mist-400">Music <span className="text-white not-italic font-semibold">Without Limits</span></div>
    </aside>
  )
}

export function TopBar() {
  const user = useAuth(s => s.user)
  const nav = useNavigate(), loc = useLocation()
  const [q, setQ] = useState(new URLSearchParams(loc.search).get('q') || '')
  useEffect(() => { if (loc.pathname === '/search') setQ(new URLSearchParams(loc.search).get('q') || '') }, [loc])
  const onSearch = loc.pathname === '/search'
  return (
    <header className="sticky top-0 z-30 safe-t bg-ink-950/85 backdrop-blur-md border-b border-white/[0.04]">
      <div className="flex items-center gap-3 px-4 md:px-8 h-16">
        <div className="lg:hidden"><Logo small /></div>
        <form className={`flex-1 max-w-2xl ${onSearch ? 'hidden' : 'hidden md:block'}`} onSubmit={e => { e.preventDefault(); q.trim() && nav(`/search?q=${encodeURIComponent(q.trim())}`) }}>
          <label className="relative block">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-mist-400" />
            <input className="input rounded-full pl-12 h-11 bg-ink-800/80" placeholder="Search songs, artists, albums…" value={q} onChange={e => setQ(e.target.value)} onFocus={() => !onSearch && nav('/search' + (q ? `?q=${encodeURIComponent(q)}` : ''))} />
          </label>
        </form>
        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <button onClick={() => nav('/profile')} className="flex items-center gap-2 rounded-full pl-1 pr-3 h-10 hover:bg-white/5" aria-label="Profile">
              <Avatar name={user.display_name} url={user.avatar_url} />
              <span className="hidden md:block text-sm font-medium max-w-[140px] truncate">{user.display_name}</span>
            </button>
          ) : (
            <>
              <button className="btn-ghost h-10 px-4 hidden sm:inline-flex" onClick={() => nav('/signup')}>Sign up</button>
              <button className="btn-primary h-10 px-5" onClick={() => nav('/login')}>Sign in</button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

export function Avatar({ name, url, size = 36 }: { name: string; url?: string | null; size?: number }) {
  return url ? <img src={url} alt="" referrerPolicy="no-referrer" style={{ width: size, height: size }} className="rounded-full object-cover ring-2 ring-emerald-500/50" />
    : <span style={{ width: size, height: size, fontSize: size * 0.42 }} className="rounded-full bg-gradient-to-br from-emerald-500 to-emerald-800 text-ink-950 font-bold flex items-center justify-center ring-2 ring-emerald-500/30">{name.slice(0, 1).toUpperCase()}</span>
}

export function BottomNav() {
  const items = [{ to: '/', label: 'Home', icon: Home }, { to: '/search', label: 'Search', icon: Search }, { to: '/library', label: 'Library', icon: Library }, { to: '/profile', label: 'Profile', icon: User }]
  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-ink-950/95 backdrop-blur border-t border-white/5 safe-b">
      <div className="grid grid-cols-4 h-16">
        {items.map(i => (
          <NavLink key={i.to} to={i.to} end={i.to === '/'} className={({ isActive }) => `flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${isActive ? 'text-emerald-400' : 'text-mist-400'}`}>
            <i.icon className="w-[22px] h-[22px]" />{i.label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export function OfflineBanner() {
  const [off, setOff] = useState(!navigator.onLine)
  useEffect(() => {
    const a = () => setOff(false), b = () => setOff(true)
    window.addEventListener('online', a); window.addEventListener('offline', b)
    return () => { window.removeEventListener('online', a); window.removeEventListener('offline', b) }
  }, [])
  if (!off) return null
  return <div className="bg-amber-500/15 text-amber-300 text-sm px-4 py-2 flex items-center gap-2 justify-center"><WifiOff className="w-4 h-4" />You're offline. Your library will sync when you reconnect.</div>
}
