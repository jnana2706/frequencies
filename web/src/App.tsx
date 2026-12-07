import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { App as CapApp } from '@capacitor/app'
import { SplashScreen } from '@capacitor/splash-screen'
import { StatusBar, Style } from '@capacitor/status-bar'
import { BottomNav, OfflineBanner, Sidebar, TopBar } from './components/Layout'
import { ExpandedPlayer, PlayerBar, VideoHost } from './components/Player'
import { AddToPlaylistModal, CreatePlaylistModal, SignInPrompt } from './components/Modals'
import { Loading, Toasts } from './components/ui'
import { useAuth } from './store/auth'
import { useLibrary } from './store/library'
import { usePlayer } from './store/player'
import { IS_NATIVE } from './lib/config'
import Home from './pages/Home'
import Search from './pages/Search'

const Discover = lazy(() => import('./pages/Discover'))
const MoodPage = lazy(() => import('./pages/Discover').then(m => ({ default: m.MoodPage })))
const AlbumPage = lazy(() => import('./pages/Collection').then(m => ({ default: m.AlbumPage })))
const ArtistPage = lazy(() => import('./pages/Collection').then(m => ({ default: m.ArtistPage })))
const CatalogPlaylistPage = lazy(() => import('./pages/Collection').then(m => ({ default: m.CatalogPlaylistPage })))
const Library = lazy(() => import('./pages/Library'))
const LikedPage = lazy(() => import('./pages/Library').then(m => ({ default: m.LikedPage })))
const MyPlaylistsPage = lazy(() => import('./pages/Library').then(m => ({ default: m.MyPlaylistsPage })))
const ArtistsPage = lazy(() => import('./pages/Library').then(m => ({ default: m.ArtistsPage })))
const AlbumsPage = lazy(() => import('./pages/Library').then(m => ({ default: m.AlbumsPage })))
const HistoryPage = lazy(() => import('./pages/Library').then(m => ({ default: m.HistoryPage })))
const PlaylistDetail = lazy(() => import('./pages/PlaylistDetail'))
const UploadPage = lazy(() => import('./pages/Upload'))
const Profile = lazy(() => import('./pages/Account').then(m => ({ default: m.Profile })))
const Settings = lazy(() => import('./pages/Account').then(m => ({ default: m.Settings })))
const Admin = lazy(() => import('./pages/Admin'))
const Login = lazy(() => import('./pages/Auth').then(m => ({ default: m.Login })))
const Signup = lazy(() => import('./pages/Auth').then(m => ({ default: m.Signup })))
const Forgot = lazy(() => import('./pages/Auth').then(m => ({ default: m.Forgot })))
const Reset = lazy(() => import('./pages/Auth').then(m => ({ default: m.Reset })))
const Scan = lazy(() => import('./pages/Misc').then(m => ({ default: m.Scan })))
const NotFound = lazy(() => import('./pages/Misc').then(m => ({ default: m.NotFound })))

function NativeBridge() {
  const nav = useNavigate(), loc = useLocation()
  useEffect(() => {
    if (!IS_NATIVE) return
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
    StatusBar.setBackgroundColor({ color: '#05070b' }).catch(() => {})
    SplashScreen.hide().catch(() => {})
    const back = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (usePlayer.getState().expanded) usePlayer.getState().setExpanded(false)
      else if (canGoBack && window.location.pathname !== '/') window.history.back()
      else CapApp.minimizeApp()
    })
    const link = CapApp.addListener('appUrlOpen', ({ url }) => { try { const u = new URL(url); nav(u.pathname + u.search) } catch { /* */ } })
    return () => { back.then(h => h.remove()); link.then(h => h.remove()) }
  }, [])
  useEffect(() => { document.getElementById('main')?.scrollTo({ top: 0 }) }, [loc.pathname])
  return null
}

const FULL = ['/login', '/signup', '/forgot', '/reset']

function Shell() {
  const loc = useLocation()
  const hasTrack = usePlayer(s => s.queue.length > 0)
  if (FULL.includes(loc.pathname)) return <Suspense fallback={<Loading />}><main className="h-full overflow-y-auto"><Routes><Route path="/login" element={<Login />} /><Route path="/signup" element={<Signup />} /><Route path="/forgot" element={<Forgot />} /><Route path="/reset" element={<Reset />} /></Routes></main></Suspense>
  return (
    <div className="h-full flex">
      <Sidebar />
      <main id="main" className={`flex-1 min-w-0 h-full overflow-y-auto ${hasTrack ? 'pb-44 lg:pb-28' : 'pb-24 lg:pb-8'}`}>
        <TopBar /><OfflineBanner />
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/search" element={<Search />} />
            <Route path="/discover" element={<Discover />} />
            <Route path="/mood/:params" element={<MoodPage />} />
            <Route path="/album/:id" element={<AlbumPage />} />
            <Route path="/artist/:id" element={<ArtistPage />} />
            <Route path="/playlist/:id" element={<CatalogPlaylistPage />} />
            <Route path="/p/:shareId" element={<PlaylistDetail />} />
            <Route path="/library" element={<Library />} />
            <Route path="/liked" element={<LikedPage />} />
            <Route path="/playlists" element={<MyPlaylistsPage />} />
            <Route path="/artists" element={<ArtistsPage />} />
            <Route path="/albums" element={<AlbumsPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/upload" element={<UploadPage />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/scan" element={<Scan />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  )
}

export default function App() {
  const ready = useAuth(s => s.ready), user = useAuth(s => s.user)
  useEffect(() => { useAuth.getState().init() }, [])
  useEffect(() => { if (user) useLibrary.getState().load(); else useLibrary.getState().reset() }, [user?.id])
  if (!ready) return <div className="h-full flex items-center justify-center"><Loading label="Starting Frequencies" /></div>
  return (
    <BrowserRouter>
      <NativeBridge />
      <Shell />
      <VideoHost /><PlayerBar /><ExpandedPlayer /><BottomNav />
      <CreatePlaylistModal /><AddToPlaylistModal /><SignInPrompt /><Toasts />
    </BrowserRouter>
  )
}
