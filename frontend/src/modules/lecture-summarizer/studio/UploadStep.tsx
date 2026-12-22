import { useRef, useState } from 'react'
import { ArrowRight, Box, FileVideo, Upload, UploadCloud } from 'lucide-react'
import { Button, ProgressBar, Surface } from '@/components/module/primitives'
import { PageHeader } from '@/components/module/ModuleShell'
import { cn } from '@/lib/utils'
import { VideoPlayer } from './VideoPlayer'
import { MetricBox } from './MetricBox'
import { fmtClock, toMB } from './format'

export interface Uploading { name: string; size: number; percent: number }
export interface Source { name: string; bytes: number; url: string; codec: string }

export function UploadStep({ uploading, source, onFile, onCompress, busy }: {
  uploading: Uploading | null
  source: Source | null
  onFile: (file: File) => void
  onCompress: () => void
  busy: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const [meta, setMeta] = useState<{ duration: number; width: number; height: number } | null>(null)

  return (
    <>
      <PageHeader eyebrow="Step 1: Ingestion" title="Video Upload & Pre-Compression Preview"
        meta="Upload your original video to inspect file parameters, play the source footage, and launch the compression pipeline." />

      {!source && (
        <Surface className="p-6">
          <input ref={input} type="file" hidden accept="video/mp4,video/webm,video/quicktime,video/x-matroska,video/*"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} />

          {!uploading ? (
            <div
              onClick={() => input.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
              onDragEnter={(e) => { e.preventDefault(); setDrag(true) }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files?.[0]; if (f) onFile(f) }}
              className={cn('flex cursor-pointer flex-col items-center rounded-md border-2 border-dashed px-6 py-14 text-center transition-colors',
                drag ? 'border-brand-400 bg-brand-400/5' : 'border-ink-700 hover:border-brand-400/60')}
            >
              <span className="mb-5 flex size-16 items-center justify-center rounded-full bg-brand-400/10 text-brand-400">
                <UploadCloud className="size-8" />
              </span>
              <h2 className="text-[17px] font-semibold text-fog-50">Drag & drop your video file here</h2>
              <p className="mt-1.5 text-[13px] text-fog-500">Supports MP4, MOV, WebM, MKV format</p>
              <Button type="button" variant="primary" className="mt-6">
                <Upload className="size-4" />Choose Video File
              </Button>
            </div>
          ) : (
            <div>
              <div className="mb-3 flex items-center justify-between gap-4">
                <span className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-fog-100">
                  <FileVideo className="size-4 shrink-0 text-brand-400" /><span className="truncate">{uploading.name}</span>
                </span>
                <span className="font-mono text-[13px] text-brand-400">{uploading.percent}%</span>
              </div>
              <ProgressBar value={uploading.percent} className="h-2" />
              <div className="mt-2 flex justify-between text-[12px] text-fog-500">
                <span>{uploading.percent < 100 ? 'Uploading to workspace...' : 'Checking the video...'}</span>
                <span>{((uploading.percent / 100) * toMB(uploading.size)).toFixed(1)} / {toMB(uploading.size).toFixed(1)} MB</span>
              </div>
            </div>
          )}
        </Surface>
      )}

      {source && (
        <div className="grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
          <Surface className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-ink-700 px-4 py-3">
              <span className="flex items-center gap-2 text-[13px] font-semibold text-fog-100">
                <span className="size-2 rounded-full bg-brand-400" />Original Source Footage
              </span>
              <span className="max-w-[55%] truncate rounded-full border border-ink-700 px-2.5 py-0.5 text-[11px] text-fog-400">{source.name}</span>
            </div>
            <VideoPlayer src={source.url}
              onMetadata={(v) => setMeta({ duration: v.duration, width: v.videoWidth, height: v.videoHeight })} />
          </Surface>

          <div className="flex flex-col gap-6">
            <Surface className="p-5">
              <h3 className="mb-4 flex items-center gap-2 text-[15px] font-semibold text-fog-100">
                <Box className="size-4 text-brand-400" />Original Video Metrics
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <MetricBox label="File Size" value={`${toMB(source.bytes).toFixed(2)} MB`} sub="Raw uploaded payload" accent />
                <MetricBox label="Duration" value={meta ? fmtClock(meta.duration) : '--:--'}
                  sub={meta ? `${Math.round(meta.duration)} seconds` : '-- seconds'} />
                <MetricBox label="Resolution" value={meta ? `${meta.width} x ${meta.height}` : '-- x --'} sub="Video dimensions" />
                <MetricBox label="Encoding Format" value={source.codec} sub="Source video / audio" />
              </div>
            </Surface>

            <Surface className="p-5">
              <h4 className="text-[15px] font-semibold text-fog-100">Ready for Compression</h4>
              <p className="mt-1.5 text-[13px] leading-relaxed text-fog-500">
                Launch the processing pipeline to extract the acoustic speaker profile and compress the video.
              </p>
              <Button variant="primary" size="lg" className="mt-4 w-full" onClick={onCompress} disabled={busy}>
                Compress Video <ArrowRight className="size-4" />
              </Button>
            </Surface>
          </div>
        </div>
      )}
    </>
  )
}
