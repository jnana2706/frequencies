/**
 * Playback engine.
 * - Catalogue tracks (YouTube Music metadata via ytmusicapi) play through the official
 *   YouTube IFrame Player API, which is the sanctioned way to play YouTube content.
 * - User uploads play through a native <audio> element streaming from our backend.
 * The iframe must stay visible (YouTube embed policy), so the host renders it in the player UI.
 */
import { mediaUrl } from '../lib/api'
import type { Track } from '../lib/types'

declare global { interface Window { YT: any; onYouTubeIframeAPIReady?: () => void } }

export type EngineEvents = {
  onState: (s: 'loading' | 'playing' | 'paused' | 'ended') => void
  onTime: (pos: number, dur: number) => void
  onError: (msg: string) => void
}

let ytReady: Promise<void> | null = null
function loadYT(): Promise<void> {
  if (ytReady) return ytReady
  ytReady = new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve()
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve() }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.onerror = () => { ytReady = null; reject(new Error("Couldn't load the YouTube player")) }
    document.head.appendChild(s)
  })
  return ytReady
}

const YT_ERRORS: Record<number, string> = {
  2: 'This track has an invalid ID', 5: "This track can't play in this browser",
  100: 'This track was removed or is private', 101: "The rights holder doesn't allow this track to play outside YouTube",
  150: "The rights holder doesn't allow this track to play outside YouTube", 153: 'YouTube player configuration error',
}

class Engine {
  ev!: EngineEvents
  yt: any = null
  ytEl: HTMLElement | null = null
  audio = new Audio()
  mode: 'yt' | 'audio' | null = null
  timer: number | null = null
  volume = 0.8
  pendingVideo: string | null = null

  constructor() {
    this.audio.preload = 'auto'
    this.audio.addEventListener('playing', () => this.ev?.onState('playing'))
    this.audio.addEventListener('pause', () => !this.audio.ended && this.ev?.onState('paused'))
    this.audio.addEventListener('waiting', () => this.ev?.onState('loading'))
    this.audio.addEventListener('ended', () => this.ev?.onState('ended'))
    this.audio.addEventListener('timeupdate', () => this.ev?.onTime(this.audio.currentTime, this.audio.duration || 0))
    this.audio.addEventListener('error', () => this.mode === 'audio' && this.ev?.onError("This upload couldn't be played. The file may be missing or unsupported."))
  }

  attach(el: HTMLElement, ev: EngineEvents) { this.ytEl = el; this.ev = ev }

  private async ensureYT() {
    await loadYT()
    if (this.yt) return
    await new Promise<void>(resolve => {
      const div = document.createElement('div'); this.ytEl!.innerHTML = ''; this.ytEl!.appendChild(div)
      this.yt = new window.YT.Player(div, {
        width: '100%', height: '100%',
        playerVars: { autoplay: 1, controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1, fs: 0, iv_load_policy: 3, origin: window.location.origin },
        events: {
          onReady: () => { this.yt.setVolume(this.volume * 100); resolve() },
          onStateChange: (e: any) => {
            const S = window.YT.PlayerState
            if (e.data === S.PLAYING) this.ev.onState('playing')
            else if (e.data === S.PAUSED) this.ev.onState('paused')
            else if (e.data === S.BUFFERING) this.ev.onState('loading')
            else if (e.data === S.ENDED) this.ev.onState('ended')
          },
          onError: (e: any) => this.ev.onError(YT_ERRORS[e.data] || `Playback error (${e.data})`),
        },
      })
    })
  }

  private tick() {
    if (this.timer) clearInterval(this.timer)
    this.timer = window.setInterval(() => {
      if (this.mode === 'yt' && this.yt?.getCurrentTime) this.ev.onTime(this.yt.getCurrentTime() || 0, this.yt.getDuration() || 0)
    }, 500)
  }

  async load(t: Track, autoplay = true, startAt = 0) {
    this.ev.onState('loading')
    if (t.source === 'upload') {
      if (this.yt?.stopVideo) this.yt.stopVideo()
      this.mode = 'audio'
      this.audio.src = mediaUrl(`/api/uploads/${t.uploadId ?? t.id.split(':')[1]}/stream`)
      this.audio.volume = this.volume
      this.audio.currentTime = startAt
      if (autoplay) this.audio.play().catch(() => this.ev.onState('paused'))
      else this.ev.onState('paused')
      return
    }
    this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load()
    this.mode = 'yt'
    try { await this.ensureYT() } catch (e: any) { this.ev.onError(e.message); return }
    if (autoplay) this.yt.loadVideoById({ videoId: t.videoId, startSeconds: startAt })
    else { this.yt.cueVideoById({ videoId: t.videoId, startSeconds: startAt }); this.ev.onState('paused') }
    this.tick()
  }
  play() { this.mode === 'audio' ? this.audio.play().catch(() => {}) : this.yt?.playVideo?.() }
  pause() { this.mode === 'audio' ? this.audio.pause() : this.yt?.pauseVideo?.() }
  seek(s: number) { if (this.mode === 'audio') this.audio.currentTime = s; else this.yt?.seekTo?.(s, true) }
  setVolume(v: number) { this.volume = v; this.audio.volume = v; this.yt?.setVolume?.(Math.round(v * 100)) }
  stop() { this.audio.pause(); this.yt?.stopVideo?.() }
}

export const engine = new Engine()
