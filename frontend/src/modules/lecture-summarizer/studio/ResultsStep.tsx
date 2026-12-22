import { useEffect, useRef, useState } from 'react'
import { Activity, AudioLines, Columns2, Download, ListVideo, Mic, TrendingDown, Upload, UserCheck, X } from 'lucide-react'
import { Button, Surface } from '@/components/module/primitives'
import { cn } from '@/lib/utils'
import { summarizerApi, type Lecture } from '../api'
import { VideoPlayer } from './VideoPlayer'
import { MetricBox } from './MetricBox'
import { COMPRESSED } from './pipeline'
import { fmtClock, toMB, type Chapter } from './format'

const chapterClock = (s: number) =>
  `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const chapterLength = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.round(s)}s`)

export function ResultsStep({ lecture, originalUrl, originalBytes, compressedBytes, chapters, onReset }: {
  lecture: Lecture
  originalUrl: string
  originalBytes: number
  compressedBytes: number
  chapters: Chapter[]
  onReset: () => void
}) {
  const player = useRef<HTMLVideoElement>(null)
  const activeRow = useRef<HTMLLIElement>(null)
  const [compare, setCompare] = useState(false)
  const [duration, setDuration] = useState(lecture.cleaned_info?.duration_sec ?? 0)
  const [time, setTime] = useState(0)

  const compressedUrl = summarizerApi.fileUrl(lecture.id, COMPRESSED)
  const fileName = `${lecture.name} (compressed).mp4`
  const originalMB = toMB(originalBytes)
  const compressedMB = toMB(compressedBytes)
  const change = originalBytes ? ((compressedBytes - originalBytes) / originalBytes) * 100 : 0
  const smaller = change <= 0
  const percent = `${smaller ? '-' : '+'}${Math.abs(change).toFixed(1)}%`
  const profile = lecture.speaker_profile
  const active = chapters.findIndex((c) => time >= c.start && time < c.end)

  useEffect(() => { activeRow.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [active])

  const playChapter = (start: number) => {
    const video = player.current
    if (!video) return
    video.currentTime = start
    video.play().catch(() => undefined)
  }

  const value = (v: number | undefined, unit = '') => (v === undefined ? '--' : `${v}${unit}`)

  return (
    <>
      <Surface className="mb-6 flex flex-wrap items-center justify-between gap-6 p-6">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-2 rounded-full bg-brand-400 px-4 py-2 text-[18px] font-bold text-white">
            <TrendingDown className={cn('size-5', !smaller && '-scale-y-100')} />{percent}
          </span>
          <div>
            <h2 className="text-[18px] font-semibold text-fog-50">Compression Complete & Verified</h2>
            <p className="text-[13px] text-fog-500">
              {smaller ? 'Size reduced by cutting non-lecture sections and re-encoding.'
                : 'This file was already small, so the output is not smaller.'}
            </p>
          </div>
        </div>
        <div className="min-w-[260px] flex-1 sm:max-w-sm">
          <div className="mb-1.5 flex justify-between text-[12px] text-fog-500">
            <span>Original: <strong className="text-fog-100">{originalMB.toFixed(2)} MB</strong></span>
            <span>Compressed: <strong className="text-brand-400">{compressedMB.toFixed(2)} MB</strong></span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-ink-800">
            <div className="h-full rounded-full bg-brand-400"
              style={{ width: `${Math.min(100, Math.max(2, (compressedBytes / (originalBytes || 1)) * 100))}%` }} />
          </div>
          <p className="mt-1.5 text-right text-[12px] font-medium text-brand-400">
            {smaller ? `Saved ${(originalMB - compressedMB).toFixed(1)} MB (${Math.abs(change).toFixed(1)}% decrease)`
              : `${(compressedMB - originalMB).toFixed(1)} MB larger`}
          </p>
        </div>
      </Surface>

      <div className="grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <Surface className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-ink-700 px-4 py-3">
              <span className="flex items-center gap-2 text-[13px] font-semibold text-fog-100">
                <span className="size-2 rounded-full bg-brand-400" />Compressed Video Stream
              </span>
              <span className="max-w-[55%] truncate rounded-full border border-brand-400/30 bg-brand-400/10 px-2.5 py-0.5 text-[11px] text-brand-400">{fileName}</span>
            </div>
            <VideoPlayer ref={player} src={compressedUrl} markers={chapters.map((c) => c.start)}
              onMetadata={(v) => setDuration(v.duration)} onTime={setTime} />
            <div className="flex justify-center border-t border-ink-700 p-3">
              <Button variant="ghost" size="sm" onClick={() => setCompare((c) => !c)}>
                <Columns2 className="size-4" />{compare ? 'Hide Side-by-Side Comparison' : 'View Side-by-Side Comparison'}
              </Button>
            </div>

            {chapters.length > 0 && (
              <div className="border-t border-ink-700">
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="flex items-center gap-2 text-[13px] font-semibold text-fog-100">
                    <ListVideo className="size-4 text-brand-400" />Chapters
                  </span>
                  <span className="text-[11px] text-fog-600">{chapters.length} topics</span>
                </div>
                <ul className="scrollbar-thin max-h-72 overflow-y-auto px-2 pb-2">
                  {chapters.map((c, i) => (
                    <li key={`${c.start}-${c.name}`} ref={i === active ? activeRow : undefined}>
                      <button type="button" onClick={() => playChapter(c.start)}
                        className={cn('flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors',
                          i === active ? 'bg-brand-400/10' : 'hover:bg-muted')}>
                        <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                          i === active ? 'bg-brand-400 text-white' : 'bg-ink-800 text-fog-400')}>{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-fog-100" title={c.name}>{c.name}</span>
                          <span className="block text-[11px] text-fog-600">{chapterClock(c.start)} — {chapterClock(c.end)}</span>
                        </span>
                        <span className="shrink-0 rounded-full border border-ink-700 px-2 py-0.5 text-[11px] text-fog-500">{chapterLength(c.end - c.start)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Surface>

          {compare && (
            <Surface className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[13px] font-semibold text-fog-100">Original (Before) vs Compressed (After)</span>
                <Button variant="ghost" size="sm" onClick={() => setCompare(false)} aria-label="Close comparison"><X className="size-4" /></Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {[['Original', originalUrl], ['Compressed', compressedUrl]].map(([label, src]) => (
                  <div key={label}>
                    <span className="eyebrow mb-1.5 block">{label}</span>
                    <video src={src} controls playsInline className="aspect-video w-full rounded-md bg-black" />
                  </div>
                ))}
              </div>
            </Surface>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <Surface className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-[15px] font-semibold text-fog-100">
              <Activity className="size-4 text-brand-400" />Compression Performance Stats
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <MetricBox label="Compressed Size" value={`${compressedMB.toFixed(2)} MB`} sub={`${compressedBytes.toLocaleString()} bytes`} accent />
              <MetricBox label="Video Length" value={fmtClock(duration)} sub={`${Math.round(duration)} seconds`} />
              <MetricBox label={smaller ? 'Size Decrease' : 'Size Change'} value={percent}
                sub={smaller ? 'Bandwidth & storage saved' : 'No space saved'} accent highlight />
              <MetricBox label="Audio Fidelity" value="48 kbps" sub="AAC, speech quality" />
            </div>
          </Surface>

          <Surface className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-[15px] font-semibold text-fog-100">
              <Mic className="size-4 text-brand-400" />Acoustic Speaker Profile
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <MetricBox label="Voice Type" accent
                value={<span className="flex items-center gap-2 capitalize"><UserCheck className="size-4" />{profile?.voice_type ?? '--'}</span>}
                sub="Acoustic classification" />
              <MetricBox label="Median Pitch" accent
                value={<span className="flex items-center gap-2"><AudioLines className="size-4" />{value(profile?.median_pitch_hz, ' Hz')}</span>}
                sub="Fundamental frequency" />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                ['Speaking Rate', value(profile?.speaking_rate_wpm, ' wpm')],
                ['SNR', value(profile?.snr_db, ' dB')],
                ['Pitch Variability', value(profile?.pitch_variability)],
                ['Speech Noise', value(profile?.rms_noise_db, ' dB')],
              ].map(([k, v]) => (
                <span key={k} className="rounded-full border border-ink-700 px-3 py-1 text-[12px] text-fog-500">
                  {k}: <strong className="font-semibold text-fog-100">{v}</strong>
                </span>
              ))}
            </div>
          </Surface>

          <div className="flex flex-wrap gap-3">
            <Button variant="primary" onClick={onReset}><Upload className="size-4" />Upload Another Video</Button>
            <a href={summarizerApi.fileUrl(lecture.id, COMPRESSED, true)} download
              className="inline-flex h-10 items-center gap-2 rounded-md border border-ink-700 px-4 text-sm text-fog-100 transition-colors hover:bg-muted">
              <Download className="size-4" />Download Video
            </a>
          </div>
        </div>
      </div>
    </>
  )
}
