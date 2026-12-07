import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, ChevronRight, Globe, Headphones, LogOut, Moon, Shield, Trash2, User as UserIcon } from 'lucide-react'
import { useAuth } from '../store/auth'
import { useLibrary } from '../store/library'
import { api } from '../lib/api'
import { Modal, Spinner } from '../components/ui'
import { Avatar } from '../components/Layout'
import { NeedsAuth } from './Library'
import { toast, toastErr } from '../store/toast'
import { tokenStore } from '../lib/api'

export function Profile() {
  const user = useAuth(s => s.user)
  const nav = useNavigate()
  const [edit, setEdit] = useState(false)
  const [sum, setSum] = useState<any>(null)
  useEffect(() => { if (user) api('/api/library/summary').then(setSum).catch(() => {}) }, [user?.id])
  if (!user) return <NeedsAuth what="your profile" />
  const stats = sum ? [['Liked', sum.likes], ['Playlists', sum.playlists], ['Following', sum.artists], ['Uploads', sum.uploads]] : []
  return (
    <div className="px-4 md:px-8 py-6 max-w-3xl flex flex-col gap-6">
      <div className="card p-6 flex flex-col sm:flex-row items-center gap-5">
        <Avatar name={user.display_name} url={user.avatar_url} size={96} />
        <div className="text-center sm:text-left flex-1 min-w-0"><div className="text-2xl font-bold truncate">{user.display_name}</div><div className="text-mist-400 truncate">{user.email}</div>
          <div className="text-xs text-mist-500 mt-1">Member since {new Date(user.created_at).toLocaleDateString()}{user.role === 'admin' ? ' · Administrator' : ''}</div></div>
        <button className="btn-ghost h-10" onClick={() => setEdit(true)}>Edit Profile</button>
      </div>
      {sum && <div className="grid grid-cols-4 gap-3">{stats.map(([l, n]) => <div key={l} className="card p-4 text-center"><div className="text-2xl font-bold text-emerald-400">{n}</div><div className="text-xs text-mist-400">{l}</div></div>)}</div>}
      <div className="card divide-y divide-white/5">
        <Link to="/settings" className="flex items-center gap-3 p-4 hover:bg-white/[0.03]"><UserIcon className="w-5 h-5 text-mist-400" />Settings & privacy<ChevronRight className="ml-auto w-4 h-4 text-mist-500" /></Link>
        <Link to="/library" className="flex items-center gap-3 p-4 hover:bg-white/[0.03]"><Headphones className="w-5 h-5 text-mist-400" />Your Library<ChevronRight className="ml-auto w-4 h-4 text-mist-500" /></Link>
        {user.role === 'admin' && <Link to="/admin" className="flex items-center gap-3 p-4 hover:bg-white/[0.03]"><Shield className="w-5 h-5 text-mist-400" />Admin dashboard<ChevronRight className="ml-auto w-4 h-4 text-mist-500" /></Link>}
        <button className="w-full flex items-center gap-3 p-4 text-red-400 hover:bg-white/[0.03]" onClick={async () => { await useAuth.getState().logout(); useLibrary.getState().reset(); nav('/') }}><LogOut className="w-5 h-5" />Log out</button>
      </div>
      {edit && <EditProfile onClose={() => setEdit(false)} />}
    </div>
  )
}

function EditProfile({ onClose }: { onClose: () => void }) {
  const user = useAuth(s => s.user)!
  const [name, setName] = useState(user.display_name), [avatar, setAvatar] = useState(user.avatar_url || ''), [busy, setBusy] = useState(false)
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    try { useAuth.getState().setUser(await api('/api/auth/me', { method: 'PATCH', body: { display_name: name, avatar_url: avatar } })); toast('Profile updated'); onClose() } catch (err) { toastErr(err) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Edit profile">
      <form onSubmit={save} className="flex flex-col gap-3">
        <div className="flex justify-center"><Avatar name={name || '?'} url={avatar || null} size={88} /></div>
        <label className="text-sm text-mist-400">Display name<input className="input mt-1" value={name} onChange={e => setName(e.target.value)} maxLength={80} required /></label>
        <label className="text-sm text-mist-400">Avatar image URL<input className="input mt-1" type="url" placeholder="https://…" value={avatar} onChange={e => setAvatar(e.target.value)} /></label>
        <button className="btn-primary mt-2" disabled={busy}>{busy ? <Spinner className="w-5 h-5 !text-ink-950" /> : 'Save'}</button>
      </form>
    </Modal>
  )
}

function Toggle({ on, onChange, label, sub, icon: I }: { on: boolean; onChange: (b: boolean) => void; label: string; sub?: string; icon: any }) {
  return (
    <label className="flex items-center gap-3 p-4 cursor-pointer">
      <I className="w-5 h-5 text-mist-400" /><span className="flex-1"><span className="block">{label}</span>{sub && <span className="text-sm text-mist-400">{sub}</span>}</span>
      <input type="checkbox" className="sr-only peer" checked={on} onChange={e => onChange(e.target.checked)} />
      <span className="w-11 h-6 rounded-full bg-ink-600 peer-checked:bg-emerald-500 relative transition after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
    </label>
  )
}

export function Settings() {
  const user = useAuth(s => s.user)
  const nav = useNavigate()
  const [pwOpen, setPwOpen] = useState(false)
  if (!user) return <NeedsAuth what="your settings" />
  const st = user.settings || {}
  const set = async (k: string, v: any) => { try { useAuth.getState().setUser(await api('/api/auth/me', { method: 'PATCH', body: { settings: { [k]: v } } })); toast('Saved') } catch (e) { toastErr(e) } }
  const delAccount = async () => {
    if (prompt('Type DELETE to permanently delete your account, playlists and uploads.') !== 'DELETE') return
    try { await api('/api/auth/me', { method: 'DELETE' }); await useAuth.getState().logout(); useLibrary.getState().reset(); toast('Account deleted'); nav('/') } catch (e) { toastErr(e) }
  }
  return (
    <div className="px-4 md:px-8 py-6 max-w-3xl flex flex-col gap-6">
      <h1 className="text-3xl md:text-4xl font-extrabold">Settings</h1>
      <section><h2 className="text-sm uppercase tracking-wider text-mist-500 mb-2">Playback</h2>
        <div className="card divide-y divide-white/5">
          <Toggle icon={Headphones} label="Autoplay similar songs" sub="Keep the music going when a single song ends" on={st.autoplay !== false} onChange={v => set('autoplay', v)} />
        </div></section>
      <section><h2 className="text-sm uppercase tracking-wider text-mist-500 mb-2">App</h2>
        <div className="card divide-y divide-white/5">
          <div className="flex items-center gap-3 p-4"><Moon className="w-5 h-5 text-mist-400" /><span className="flex-1">Appearance</span><span className="text-mist-400 text-sm">Dark</span></div>
          <label className="flex items-center gap-3 p-4"><Globe className="w-5 h-5 text-mist-400" /><span className="flex-1">Language</span>
            <select className="bg-ink-800 rounded-lg px-3 h-9 border border-white/10" value={st.language || 'en'} onChange={e => set('language', e.target.value)}><option value="en">English</option></select></label>
          <Toggle icon={Bell} label="Product updates" sub="Allow Frequencies to send occasional email updates" on={st.notifications !== false} onChange={v => set('notifications', v)} />
        </div></section>
      <section><h2 className="text-sm uppercase tracking-wider text-mist-500 mb-2">Privacy</h2>
        <div className="card divide-y divide-white/5">
          <Toggle icon={Shield} label="Private listening" sub="Don't record what I play in Recently Played" on={!!st.private_history} onChange={v => set('private_history', v)} />
        </div></section>
      <section><h2 className="text-sm uppercase tracking-wider text-mist-500 mb-2">Account</h2>
        <div className="card divide-y divide-white/5">
          <div className="flex items-center gap-3 p-4"><UserIcon className="w-5 h-5 text-mist-400" /><span className="flex-1">Email</span><span className="text-mist-400 text-sm truncate">{user.email}</span></div>
          <button className="w-full flex items-center gap-3 p-4 hover:bg-white/[0.03]" onClick={() => setPwOpen(true)}><Shield className="w-5 h-5 text-mist-400" />{user.has_password ? 'Change password' : 'Set a password'}<ChevronRight className="ml-auto w-4 h-4 text-mist-500" /></button>
          <button className="w-full flex items-center gap-3 p-4 hover:bg-white/[0.03]" onClick={async () => { await useAuth.getState().logout(true); useLibrary.getState().reset(); toast('Signed out on all devices'); nav('/login') }}><LogOut className="w-5 h-5 text-mist-400" />Sign out everywhere</button>
          <button className="w-full flex items-center gap-3 p-4 text-red-400 hover:bg-white/[0.03]" onClick={delAccount}><Trash2 className="w-5 h-5" />Delete account</button>
        </div></section>
      {pwOpen && <PasswordModal hasPassword={user.has_password} onClose={() => setPwOpen(false)} />}
    </div>
  )
}

function PasswordModal({ hasPassword, onClose }: { hasPassword: boolean; onClose: () => void }) {
  const [cur, setCur] = useState(''), [nw, setNw] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('')
    try { const r = await api<any>('/api/auth/password', { body: { current_password: cur, new_password: nw } }); tokenStore.set(r.token); useAuth.getState().setUser({ ...useAuth.getState().user!, has_password: true }); toast('Password updated'); onClose() } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={hasPassword ? 'Change password' : 'Set a password'}>
      <form onSubmit={save} className="flex flex-col gap-3">
        {hasPassword && <input className="input" type="password" placeholder="Current password" autoComplete="current-password" value={cur} onChange={e => setCur(e.target.value)} required />}
        <input className="input" type="password" placeholder="New password (8+ characters)" autoComplete="new-password" minLength={8} value={nw} onChange={e => setNw(e.target.value)} required />
        {err && <p className="text-red-400 text-sm">{err}</p>}
        <button className="btn-primary" disabled={busy}>{busy ? <Spinner className="w-5 h-5 !text-ink-950" /> : 'Update'}</button>
      </form>
    </Modal>
  )
}
