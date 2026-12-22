import * as React from 'react'
import { Maximize, Pause, PictureInPicture2, Play, Volume2, VolumeX } from 'lucide-react'
import { cn } from '@/lib/utils'
import { fmtClock } from './format'

const SPEEDS = ['0.75', '1', '1.25', '1.5', '2']

/** Custom player used for both the original and the compressed video. `markers` are chapter starts in seconds. */
export const VideoPlayer = React.forwardRef<HTMLVideoElement, {
  src: string
  markers?: number[]
  onMetadata?: (video: HTMLVideoElement) => void
  onTime?: (seconds: number) => void
}>(function VideoPlayer({ src, markers = [], onMetadata, onTime }, ref) {
  const wrapper = React.useRef<HTMLDivElement>(null)
  const video = React.useRef<HTMLVideoElement>(null)
  const dragging = React.useRef(false)
  React.useImperativeHandle(ref, () => video.current as HTMLVideoElement)

  const [playing, setPlaying] = React.useState(false)
  const [time, setTime] = React.useState(0)
  const [duration, setDuration] = React.useState(0)
  const [buffered, setBuffered] = React.useState(0)
  const [volume, setVolume] = React.useState(1)
  const [muted, setMuted] = React.useState(false)
  const [speed, setSpeed] = React.useState('1')

  React.useEffect(() => { setPlaying(false); setTime(0); setDuration(0); setBuffered(0) }, [src])

  const toggle = () => {
    const v = video.current
    if (!v) return
    if (v.paused || v.ended) v.play().catch(() => undefined)
    else v.pause()
  }

  const seek = (e: React.PointerEvent<HTMLDivElement>) => {
    const v = video.current
    if (!v?.duration) return
    const rect = e.currentTarget.getBoundingClientRect()
    v.currentTime = (Math.max(0, Math.min(e.clientX - rect.left, rect.width)) / rect.width) * v.duration
    setTime(v.currentTime)
  }

  const changeVolume = (value: number) => {
    const v = video.current
    if (!v) return
    v.volume = value
    v.muted = value === 0
  }

  const toggleMute = () => {
    const v = video.current
    if (!v) return
    if (v.muted || v.volume === 0) { v.muted = false; if (v.volume === 0) v.volume = 0.8 }
    else v.muted = true
  }

  const pip = async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture()
      else await video.current?.requestPictureInPicture()
    } catch { /* not available for this video */ }
  }

  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else wrapper.current?.requestFullscreen?.()
  }

  const pct = (value: number) => `${duration ? Math.min(100, (value / duration) * 100) : 0}%`
  const button = 'flex size-8 items-center justify-center rounded-sm text-white/85 transition-colors hover:bg-white/15 hover:text-white'

  return (
    <div ref={wrapper} className="group relative aspect-video w-full overflow-hidden bg-black">
      <video
        ref={video} src={src} preload="metadata" playsInline className="size-full object-contain"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => { setDuration(e.currentTarget.duration); onMetadata?.(e.currentTarget) }}
        onTimeUpdate={(e) => { setTime(e.currentTarget.currentTime); onTime?.(e.currentTarget.currentTime) }}
        onProgress={(e) => {
          const b = e.currentTarget.buffered
          if (b.length) setBuffered(b.end(b.length - 1))
        }}
        onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted) }}
      />

      <button type="button" onClick={toggle} aria-label={playing ? 'Pause video' : 'Play video'}
        className="absolute inset-0 flex items-center justify-center">
        {!playing && (
          <span className="flex size-16 items-center justify-center rounded-full bg-brand-400 text-white shadow-lg">
            <Play className="size-7 translate-x-0.5 fill-current" />
          </span>
        )}
      </button>

      <div className={cn(
        'absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-3 pb-2 pt-6 transition-opacity',
        playing && 'opacity-0 focus-within:opacity-100 group-hover:opacity-100',
      )}>
        <div
          className="relative cursor-pointer touch-none py-2" aria-label="Seek"
          onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); seek(e) }}
          onPointerMove={(e) => { if (dragging.current) seek(e) }}
          onPointerUp={() => { dragging.current = false }}
        >
          <div className="relative h-1.5 rounded-full bg-white/25">
            <div className="absolute inset-y-0 left-0 rounded-full bg-white/30" style={{ width: pct(buffered) }} />
            <div className="absolute inset-y-0 left-0 rounded-full bg-brand-400" style={{ width: pct(time) }} />
            {duration > 0 && markers.filter((m) => m > 0 && m < duration).map((m) => (
              <span key={m} className="absolute inset-y-0 w-0.5 bg-white" style={{ left: pct(m) }} />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-white">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" onClick={toggle} className={button} aria-label="Play or pause">
              {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
            </button>
            <button type="button" onClick={toggleMute} className={button} aria-label="Mute or unmute">
              {muted || volume === 0 ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
            <input type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume} aria-label="Volume"
              onChange={(e) => changeVolume(Number(e.target.value))} className="h-1 w-16 cursor-pointer accent-white" />
            <span className="whitespace-nowrap font-mono text-[11px] text-white/85">{fmtClock(time)} / {fmtClock(duration)}</span>
          </div>
          <div className="flex items-center gap-1">
            <select value={speed} aria-label="Playback speed"
              onChange={(e) => { setSpeed(e.target.value); if (video.current) video.current.playbackRate = Number(e.target.value) }}
              className="h-7 cursor-pointer rounded-sm border border-white/25 bg-black/60 px-1 text-[11px] text-white">
              {SPEEDS.map((s) => <option key={s} value={s}>{s}x</option>)}
            </select>
            {document.pictureInPictureEnabled && (
              <button type="button" onClick={pip} className={button} aria-label="Picture in picture" title="Picture in Picture">
                <PictureInPicture2 className="size-4" />
              </button>
            )}
            <button type="button" onClick={fullscreen} className={button} aria-label="Toggle fullscreen">
              <Maximize className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
})
