import { useEffect, useState } from 'react'
import { Activity, Database, HardDrive, ListMusic, RefreshCw, Shield, Upload, Users } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../store/auth'
import { Empty, ErrorBox, Loading } from '../components/ui'
import { fmtBytes, ago, artistsText } from '../lib/format'
import { toast, toastErr } from '../store/toast'

const TABS = ['Overview', 'Users', 'Uploads', 'Playlists', 'Errors'] as const

export default function Admin() {
  const user = useAuth(s => s.user)
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview')
  if (!user || user.role !== 'admin') return <div className="p-8"><Empty icon={<Shield />} title="Admins only" text="You don't have access to this page." /></div>
  return (
    <div className="px-4 md:px-8 py-6 flex flex-col gap-6">
      <h1 className="text-3xl md:text-4xl font-extrabold">Admin Dashboard</h1>
      <div className="flex gap-2 overflow-x-auto">{TABS.map(t => <button key={t} className={`chip shrink-0 ${tab === t ? 'chip-on' : ''}`} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'Overview' && <Overview />}{tab === 'Users' && <UsersTab />}{tab === 'Uploads' && <UploadsTab />}{tab === 'Playlists' && <PlaylistsTab />}{tab === 'Errors' && <ErrorsTab />}
    </div>
  )
}

function useAdmin<T>(path: string) {
  const [d, setD] = useState<T | null>(null), [e, setE] = useState<any>(null)
  const load = () => { setE(null); api<T>(path).then(setD).catch(setE) }
  useEffect(load, [path])
  return { d, e, load }
}

function Overview() {
  const s = useAdmin<any>('/api/admin/stats'), p = useAdmin<any>('/api/admin/provider')
  if (s.e) return <ErrorBox error={s.e} retry={s.load} />
  if (!s.d) return <Loading />
  const d = s.d
  const cards = [[Users, 'Users', d.users, `${d.newUsers7d} new this week`], [Activity, 'Active (24h)', d.activeUsers24h, `${d.plays7d} plays in 7 days`], [ListMusic, 'Playlists', d.playlists, `${d.publicPlaylists} public`], [Upload, 'Uploads', d.uploads, fmtBytes(d.uploadBytes)]]
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{cards.map(([I, l, n, sub]: any) => <div key={l} className="card p-5"><I className="w-5 h-5 text-emerald-400" /><div className="text-3xl font-bold mt-3">{n}</div><div className="text-sm">{l}</div><div className="text-xs text-mist-400 mt-1">{sub}</div></div>)}</div>
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card p-5"><div className="flex items-center justify-between mb-3"><h3 className="font-bold">Catalogue provider</h3><button className="btn-icon" aria-label="Recheck" onClick={p.load}><RefreshCw className="w-4 h-4" /></button></div>
          {!p.d ? <Loading label="Checking" /> : <div className="text-sm space-y-1.5"><div className="flex items-center gap-2"><span className={`w-2.5 h-2.5 rounded-full ${p.d.ok ? 'bg-emerald-500' : 'bg-red-500'}`} />{p.d.provider}: {p.d.ok ? `online (${p.d.latency_ms} ms)` : 'unreachable'}</div>{(p.d.error || p.d.last_error) && <div className="text-mist-400">Last error: {p.d.error || p.d.last_error}</div>}</div>}</div>
        <div className="card p-5"><h3 className="font-bold mb-3 flex items-center gap-2"><HardDrive className="w-4 h-4" />Storage</h3>
          <div className="text-sm text-mist-300">Uploads use {fmtBytes(d.uploadBytes)}. Disk free {fmtBytes(d.diskFreeBytes)} of {fmtBytes(d.diskTotalBytes)}.</div>
          <div className="h-2 rounded bg-white/10 mt-3"><div className="h-full rounded bg-emerald-500" style={{ width: `${100 - (d.diskFreeBytes / d.diskTotalBytes) * 100}%` }} /></div></div>
        <div className="card p-5"><h3 className="font-bold mb-3 flex items-center gap-2"><Database className="w-4 h-4" />Configuration</h3>
          <dl className="grid grid-cols-2 gap-y-1.5 text-sm">{Object.entries(d.config).map(([k, v]) => <><dt className="text-mist-400" key={k}>{k}</dt><dd className="truncate">{String(v)}</dd></>)}</dl></div>
        <div className="card p-5"><h3 className="font-bold mb-3">Top tracks (7 days)</h3>{d.topTracks7d.length ? <ol className="text-sm space-y-1.5">{d.topTracks7d.map((t: any, i: number) => <li key={i} className="flex justify-between gap-3"><span className="truncate">{i + 1}. {t.track?.title} · <span className="text-mist-400">{artistsText(t.track?.artists)}</span></span><span className="text-mist-400">{t.plays}</span></li>)}</ol> : <p className="text-sm text-mist-400">No plays yet.</p>}</div>
      </div>
    </div>
  )
}

function UsersTab() {
  const [q, setQ] = useState('')
  const u = useAdmin<any[]>(`/api/admin/users?q=${encodeURIComponent(q)}`)
  const patch = async (id: number, body: any) => { try { await api(`/api/admin/users/${id}`, { method: 'PATCH', body }); toast('Updated'); u.load() } catch (e) { toastErr(e) } }
  return (
    <div className="flex flex-col gap-3">
      <input className="input max-w-sm" placeholder="Search users" value={q} onChange={e => setQ(e.target.value)} />
      {u.e ? <ErrorBox error={u.e} retry={u.load} /> : !u.d ? <Loading /> : <div className="card overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-mist-500"><tr>{['User', 'Role', 'Playlists', 'Uploads', 'Last seen', ''].map(h => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
        <tbody>{u.d.map(x => <tr key={x.id} className="border-t border-white/5"><td className="p-3"><div className="font-medium">{x.name}</div><div className="text-mist-400">{x.email}</div></td><td className="p-3">{x.role}{x.disabled && <span className="text-red-400"> · disabled</span>}</td><td className="p-3">{x.playlists}</td><td className="p-3">{x.uploads}</td><td className="p-3 text-mist-400">{x.lastSeen ? ago(x.lastSeen) : 'never'}</td>
          <td className="p-3 whitespace-nowrap text-right"><button className="chip h-8" onClick={() => patch(x.id, { role: x.role === 'admin' ? 'user' : 'admin' })}>{x.role === 'admin' ? 'Make user' : 'Make admin'}</button> <button className="chip h-8" onClick={() => patch(x.id, { disabled: !x.disabled })}>{x.disabled ? 'Enable' : 'Disable'}</button></td></tr>)}</tbody></table></div>}
    </div>
  )
}

function UploadsTab() {
  const u = useAdmin<any[]>('/api/admin/uploads')
  const remove = async (id: number) => { if (!confirm('Remove this upload for copyright or policy reasons?')) return; try { await api(`/api/admin/uploads/${id}/remove`, { method: 'POST' }); toast('Upload removed'); u.load() } catch (e) { toastErr(e) } }
  if (u.e) return <ErrorBox error={u.e} retry={u.load} />
  if (!u.d) return <Loading />
  if (!u.d.length) return <Empty title="No uploads yet" />
  return <div className="card overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-mist-500"><tr>{['Track', 'Owner', 'Size', 'Status', ''].map(h => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
    <tbody>{u.d.map(x => <tr key={x.id} className="border-t border-white/5"><td className="p-3"><div className="font-medium">{x.title}</div><div className="text-mist-400">{x.artist || '—'} · {x.mime}</div></td><td className="p-3">{x.owner}</td><td className="p-3">{fmtBytes(x.size)}</td><td className="p-3">{x.status}</td><td className="p-3 text-right">{x.status === 'active' && <button className="chip h-8 !text-red-400" onClick={() => remove(x.id)}>Remove</button>}</td></tr>)}</tbody></table></div>
}

function PlaylistsTab() {
  const u = useAdmin<any[]>('/api/admin/playlists')
  const priv = async (id: string) => { try { await api(`/api/admin/playlists/${id}/make-private`, { method: 'POST' }); toast('Playlist made private'); u.load() } catch (e) { toastErr(e) } }
  if (u.e) return <ErrorBox error={u.e} retry={u.load} />
  if (!u.d) return <Loading />
  return <div className="card overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-mist-500"><tr>{['Playlist', 'Owner', 'Tracks', 'Visibility', ''].map(h => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
    <tbody>{u.d.map(x => <tr key={x.shareId} className="border-t border-white/5"><td className="p-3"><a className="font-medium hover:underline" href={`/p/${x.shareId}`}>{x.name}</a></td><td className="p-3">{x.owner}</td><td className="p-3">{x.tracks}</td><td className="p-3">{x.isPublic ? 'Public' : 'Private'}</td><td className="p-3 text-right">{x.isPublic && <button className="chip h-8" onClick={() => priv(x.shareId)}>Make private</button>}</td></tr>)}</tbody></table></div>
}

function ErrorsTab() {
  const u = useAdmin<any[]>('/api/admin/errors')
  if (u.e) return <ErrorBox error={u.e} retry={u.load} />
  if (!u.d) return <Loading />
  if (!u.d.length) return <Empty title="No server errors logged" text="Unhandled backend errors appear here." />
  return <div className="card divide-y divide-white/5">{u.d.map((x, i) => <details key={i} className="p-3"><summary className="cursor-pointer text-sm"><span className="text-mist-400">{ago(x.at)}</span> · {x.path}</summary><pre className="text-xs text-mist-300 whitespace-pre-wrap mt-2">{x.message}</pre></details>)}</div>
}
