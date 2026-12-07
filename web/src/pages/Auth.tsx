import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../store/auth'
import { useLibrary } from '../store/library'
import { Logo, Spinner } from '../components/ui'
import { toast } from '../store/toast'
import { IS_NATIVE } from '../lib/config'

declare global { interface Window { google?: any } }

function Shell({ children, title, sub }: { children: React.ReactNode; title: string; sub: string }) {
  return (
    <div className="min-h-full flex items-center justify-center px-4 py-10 relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-[480px] h-[480px] rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="w-full max-w-[440px] card p-7 md:p-9 relative">
        <div className="flex justify-center mb-6"><Logo /></div>
        <h1 className="text-2xl font-bold text-center">{title}</h1>
        <p className="text-mist-400 text-center mt-1 mb-6">{sub}</p>
        {children}
      </div>
    </div>
  )
}

function Password({ value, onChange, placeholder = 'Password', auto = 'current-password' }: { value: string; onChange: (v: string) => void; placeholder?: string; auto?: string }) {
  const [show, setShow] = useState(false)
  return <label className="relative block"><input className="input pr-12" type={show ? 'text' : 'password'} placeholder={placeholder} autoComplete={auto} value={value} onChange={e => onChange(e.target.value)} required minLength={auto === 'new-password' ? 8 : 1} />
    <button type="button" aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-3 top-1/2 -translate-y-1/2 text-mist-400" onClick={() => setShow(!show)}>{show ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}</button></label>
}

function useAfterAuth() {
  const nav = useNavigate(), loc = useLocation() as any
  return (token: string, user: any) => { useAuth.getState().setSession(token, user); useLibrary.getState().load(); toast(`Welcome, ${user.display_name}`); nav(loc.state?.from || '/', { replace: true }) }
}

function GoogleButton() {
  const cid = useAuth(s => s.config.googleClientId)
  const ref = useRef<HTMLDivElement>(null)
  const after = useAfterAuth()
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!cid || IS_NATIVE || !ref.current) return
    const init = () => {
      window.google.accounts.id.initialize({ client_id: cid, callback: async (r: any) => { try { const d = await api<any>('/api/auth/google', { body: { credential: r.credential } }); after(d.token, d.user) } catch (e: any) { setErr(e.message) } } })
      window.google.accounts.id.renderButton(ref.current, { theme: 'filled_black', size: 'large', shape: 'pill', width: 360, text: 'continue_with' })
    }
    if (window.google?.accounts) init()
    else { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = init; document.head.appendChild(s) }
  }, [cid])
  if (!cid || IS_NATIVE) return null  // only shown when configured (web); never a dead button
  return <><div className="flex items-center gap-3 my-5 text-xs text-mist-500"><span className="h-px flex-1 bg-white/10" />or continue with<span className="h-px flex-1 bg-white/10" /></div><div ref={ref} className="flex justify-center" />{err && <p className="text-red-400 text-sm text-center mt-2">{err}</p>}</>
}

export function Login() {
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const after = useAfterAuth()
  const recovery = useAuth(s => s.config.emailRecovery)
  const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { const d = await api<any>('/api/auth/login', { body: { email, password: pw } }); after(d.token, d.user) } catch (e: any) { setErr(e.message) } finally { setBusy(false) } }
  return (
    <Shell title="Welcome back" sub="Sign in to unlock personalised features">
      <div className="grid grid-cols-2 p-1 bg-ink-800 rounded-full mb-5"><span className="h-10 rounded-full bg-ink-600 flex items-center justify-center font-semibold text-emerald-400">Sign In</span><Link to="/signup" className="h-10 flex items-center justify-center text-mist-300">Sign Up</Link></div>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input className="input" type="email" placeholder="Email address" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
        <Password value={pw} onChange={setPw} />
        {recovery && <Link to="/forgot" className="text-sm text-emerald-400 self-end">Forgot password?</Link>}
        {err && <p className="text-red-400 text-sm">{err}</p>}
        <button className="btn-primary h-12 mt-1" disabled={busy}>{busy ? <Spinner className="w-5 h-5 !text-ink-950" /> : 'Sign In'}</button>
      </form>
      <GoogleButton />
      <p className="text-center text-sm text-mist-400 mt-6"><Link to="/" className="hover:text-white">Continue browsing as a guest</Link></p>
    </Shell>
  )
}

export function Signup() {
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [pw, setPw] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const after = useAfterAuth()
  const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { const d = await api<any>('/api/auth/register', { body: { email, password: pw, display_name: name } }); after(d.token, d.user) } catch (e: any) { setErr(e.message) } finally { setBusy(false) } }
  return (
    <Shell title="Create your account" sub="Free forever. Listen, like and build playlists.">
      <div className="grid grid-cols-2 p-1 bg-ink-800 rounded-full mb-5"><Link to="/login" className="h-10 flex items-center justify-center text-mist-300">Sign In</Link><span className="h-10 rounded-full bg-ink-600 flex items-center justify-center font-semibold text-emerald-400">Sign Up</span></div>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input className="input" placeholder="Display name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} required maxLength={80} />
        <input className="input" type="email" placeholder="Email address" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
        <Password value={pw} onChange={setPw} placeholder="Password (8+ characters)" auto="new-password" />
        {err && <p className="text-red-400 text-sm">{err}</p>}
        <button className="btn-primary h-12 mt-1" disabled={busy}>{busy ? <Spinner className="w-5 h-5 !text-ink-950" /> : 'Create account'}</button>
      </form>
      <GoogleButton />
    </Shell>
  )
}

export function Forgot() {
  const [email, setEmail] = useState(''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { await api('/api/auth/forgot', { body: { email } }); setSent(true) } catch (e: any) { setErr(e.message) } finally { setBusy(false) } }
  return (
    <Shell title="Reset your password" sub="We'll email you a link that's valid for one hour.">
      {sent ? <p className="text-center text-emerald-300">If an account exists for {email}, a reset link is on its way.</p> : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <input className="input" type="email" placeholder="Email address" value={email} onChange={e => setEmail(e.target.value)} required />
          {err && <p className="text-red-400 text-sm">{err}</p>}
          <button className="btn-primary h-12" disabled={busy}>{busy ? <Spinner className="w-5 h-5 !text-ink-950" /> : 'Send reset link'}</button>
        </form>)}
      <p className="text-center text-sm mt-6"><Link to="/login" className="text-emerald-400">Back to sign in</Link></p>
    </Shell>
  )
}

export function Reset() {
  const [sp] = useSearchParams()
  const [pw, setPw] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const after = useAfterAuth()
  const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { const d = await api<any>('/api/auth/reset', { body: { token: sp.get('token'), password: pw } }); after(d.token, d.user) } catch (e: any) { setErr(e.message) } finally { setBusy(false) } }
  return (
    <Shell title="Choose a new password" sub="You'll be signed in afterwards.">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Password value={pw} onChange={setPw} placeholder="New password (8+ characters)" auto="new-password" />
        {err && <p className="text-red-400 text-sm">{err}</p>}
        <button className="btn-primary h-12" disabled={busy}>{busy ? <Spinner className="w-5 h-5 !text-ink-950" /> : 'Update password'}</button>
      </form>
    </Shell>
  )
}
