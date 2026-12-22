import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AlertCircle, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Workspace, PhaseStepper, SidebarGroup } from '@/components/module/ModuleShell'
import { Button, Note } from '@/components/module/primitives'
import { SummarizerSidebar } from '../components/SummarizerSidebar'
import { summarizerApi, type Lecture } from '../api'
import { UploadStep, type Uploading } from '../studio/UploadStep'
import { ResultsStep } from '../studio/ResultsStep'
import { ProcessingModal } from '../studio/ProcessingModal'
import { COMPRESSED, fileBytes, isStopped, runPipeline, type Jobs, type Progress } from '../studio/pipeline'
import { clockToSeconds } from '../studio/format'
import { demoUpload, isDemo, isDemoFile, runDemo } from '../studio/demo'

/** What survives leaving the page or reloading it. */
interface Run { wid: string; name: string; bytes: number; step: 'preview' | 'processing' | 'results'; jobs: Jobs; startedAt: number }

const KEY = 'summ-studio'
const VIDEO = /\.(mp4|mov|avi|mkv|webm)$/i

function loadRun(): Run | null {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') } catch { return null }
}

const codecName = (c?: string) => (c ? ({ h264: 'H.264', hevc: 'H.265', aac: 'AAC', vp9: 'VP9', av1: 'AV1', opus: 'Opus' }[c] ?? c.toUpperCase()) : '')

export default function CompressStudio() {
  const location = useLocation()
  const qc = useQueryClient()
  const [run, setRun] = useState<Run | null>(loadRun)
  const [uploading, setUploading] = useState<Uploading | null>(null)
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [lecture, setLecture] = useState<Lecture | null>(null)
  const [compressedBytes, setCompressedBytes] = useState(0)
  const [progress, setProgress] = useState<Progress>({ percent: 0, step: 0, message: '' })
  const [error, setError] = useState<string | null>(null)
  const generation = useRef(0)   // bumped on reset so a late upload response is ignored

  useEffect(() => {
    if (run) sessionStorage.setItem(KEY, JSON.stringify(run))
    else sessionStorage.removeItem(KEY)
  }, [run])
  useEffect(() => () => { if (blobUrl) URL.revokeObjectURL(blobUrl) }, [blobUrl])

  const reset = useCallback(() => {
    generation.current += 1
    setRun(null); setUploading(null); setBlobUrl(null); setLecture(null); setError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  // "New lecture" in the sidebar points at this same page, so a repeat click starts over.
  const firstKey = useRef(location.key)
  useEffect(() => {
    if (location.key === firstKey.current) return
    firstKey.current = location.key
    reset()
  }, [location.key, reset])

  const wid = run?.wid
  const step = run?.step

  // Details of the stored lecture (codec for the preview, everything for the results page).
  useEffect(() => {
    if (!wid || step === 'processing') return
    let alive = true
    let retry: ReturnType<typeof setTimeout> | undefined
    const load = () => summarizerApi.get(wid)
      .then(async (l) => {
        const bytes = step === 'results' ? await fileBytes(summarizerApi.fileUrl(wid, COMPRESSED)) : 0
        if (!alive) return
        setLecture(l); setCompressedBytes(bytes)
        // the codec is only known once the first analysis has finished
        if (!l.video_info) retry = setTimeout(load, 4000)
      })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : String(e)) })
    load()
    return () => { alive = false; clearTimeout(retry) }
  }, [wid, step])

  // The processing run. Restarts where it left off after navigating away and back.
  const jobs = useRef<Jobs>({})
  jobs.current = run?.jobs ?? {}
  const startedAt = useRef(0)
  startedAt.current = run?.startedAt ?? 0
  useEffect(() => {
    if (!wid || step !== 'processing' || error) return
    const controller = new AbortController()
    const options = {
      signal: controller.signal,
      onProgress: setProgress,
      onJob: (stage: keyof Jobs, id: string) => setRun((r) => (r ? { ...r, jobs: { ...r.jobs, [stage]: id } } : r)),
    }
    const work = isDemo(wid) ? runDemo(startedAt.current, options) : runPipeline(wid, { ...jobs.current }, options)
    work
      .then(({ chapterError }) => {
        setRun((r) => (r ? { ...r, step: 'results' } : r))
        qc.invalidateQueries({ queryKey: ['summ-list'] })
        if (chapterError) toast.error(`Chapters could not be generated: ${chapterError}`)
        else toast.success('Compression analysis complete!')
        window.scrollTo({ top: 0, behavior: 'smooth' })
      })
      .catch((e) => { if (!isStopped(e) && !controller.signal.aborted) setError(e instanceof Error ? e.message : String(e)) })
    return () => controller.abort()
  }, [wid, step, error, qc])

  async function selectFile(file: File) {
    if (!file.type.startsWith('video/') && !VIDEO.test(file.name)) {
      toast.error('Please select a valid video file (MP4, WebM, MOV, etc.)')
      return
    }
    const mine = ++generation.current
    const name = file.name.replace(/\.[^.]+$/, '')
    setError(null); setLecture(null)
    setUploading({ name: file.name, size: file.size, percent: 0 })
    try {
      if (isDemoFile(file)) {
        const demoId = await demoUpload((percent) => {
          if (generation.current === mine) setUploading((u) => (u ? { ...u, percent } : u))
        })
        if (generation.current !== mine) return
        setBlobUrl(URL.createObjectURL(file))
        setUploading(null)
        setRun({ wid: demoId, name: file.name, bytes: file.size, step: 'preview', jobs: {}, startedAt: 0 })
        toast.success('Video uploaded successfully!')
        return
      }
      // The same file processed earlier is reused, so its results open without another long run.
      const sizeMb = Math.round(file.size / 1e5) / 10
      const known = (await summarizerApi.list()).find((l) => l.analyzed && l.name === name && l.video_info?.size_mb === sizeMb)
      let next: Run
      if (known) {
        next = { wid: known.id, name: file.name, bytes: file.size, step: 'preview', jobs: {}, startedAt: 0 }
      } else {
        // review=true analyses the lecture and stops; nothing is cut until "Compress Video".
        const created = await summarizerApi.create(file, {}, true, (percent) => {
          if (generation.current === mine) setUploading((u) => (u ? { ...u, percent } : u))
        })
        next = { wid: created.workspace_id, name: file.name, bytes: file.size, step: 'preview', jobs: { analyze: created.job_id }, startedAt: 0 }
      }
      qc.invalidateQueries({ queryKey: ['summ-list'] })
      if (generation.current !== mine) return
      setBlobUrl(URL.createObjectURL(file))
      setUploading(null)
      setRun(next)
      toast.success(known ? 'This video was processed before. Its saved results will be used.' : 'Video uploaded successfully!')
    } catch (e) {
      if (generation.current !== mine) return
      setUploading(null)
      setError(e instanceof Error ? e.message : 'Upload failed')
    }
  }

  const compress = () => {
    setError(null)
    setProgress({ percent: 0, step: 0, message: '' })
    setRun((r) => (r ? { ...r, step: 'processing', startedAt: Date.now() } : r))
  }

  const originalUrl = blobUrl ?? (run ? summarizerApi.fileUrl(run.wid, 'source.mp4') : '')
  const info = lecture?.video_info as (Lecture['video_info'] & { audio?: { codec?: string } | null }) | undefined
  const codec = [codecName(info?.video?.codec), codecName(info?.audio?.codec)].filter(Boolean).join(' / ') || '--'
  const showResults = run?.step === 'results' && lecture && lecture.id === run.wid && compressedBytes > 0
  // Chapters never run past the end of the video.
  const length = lecture?.cleaned_info?.duration_sec ?? 0
  const chapters = (lecture?.topics?.topics ?? [])
    .map((t) => ({ name: t.name, start: clockToSeconds(t.start), end: Math.min(clockToSeconds(t.end), Math.ceil(length)) }))
    .filter((c) => c.start < c.end)

  const sidebar = (
    <SummarizerSidebar>
      <SidebarGroup title="Progress">
        <PhaseStepper current={run?.step === 'processing' || run?.step === 'results' ? 1 : 0} phases={['Upload Video', 'Compression & Analysis']} />
      </SidebarGroup>
    </SummarizerSidebar>
  )

  return (
    <Workspace sidebar={sidebar} wide>
      <div className="relative min-h-[calc(100vh-9rem)]">
        {run && (
          <div className="mb-4 flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => { reset(); toast('Reset to Page 1') }}>
              <RotateCcw className="size-4" />New Upload
            </Button>
          </div>
        )}
        {error && <Note icon={<AlertCircle className="size-4" />} className="mb-5 border-danger/25 text-danger">{error}</Note>}

        {showResults ? (
          <ResultsStep lecture={lecture} originalUrl={originalUrl} originalBytes={run.bytes}
            compressedBytes={compressedBytes} chapters={chapters} onReset={reset} />
        ) : run?.step === 'results' ? (
          !error && <p className="text-[13px] text-fog-500">Loading results…</p>
        ) : (
          <UploadStep
            uploading={uploading}
            source={run ? { name: run.name, bytes: run.bytes, url: originalUrl, codec } : null}
            onFile={selectFile}
            onCompress={compress}
            busy={run?.step === 'processing' && !error}
          />
        )}

        {run?.step === 'processing' && !error && <ProcessingModal progress={progress} startedAt={run.startedAt} />}
      </div>
    </Workspace>
  )
}
