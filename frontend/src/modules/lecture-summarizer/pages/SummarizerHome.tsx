import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, ArrowRight } from 'lucide-react'
import { Workspace, PageHeader, PhaseStepper, SidebarGroup } from '@/components/module/ModuleShell'
import { Button, Note, ProgressBar } from '@/components/module/primitives'
import { FileDropzone } from '@/components/module/FileDropzone'
import { Switch } from '@/components/module/Switch'
import { SummarizerSidebar } from '../components/SummarizerSidebar'
import { SettingsForm } from '../components/SettingsForm'
import { summarizerApi, type CleanerSettings } from '../api'

export const PHASES = ['Upload', 'Analyse', 'Review', 'Render', 'Results'] as const

export default function SummarizerHome() {
  const navigate = useNavigate()
  const { data: status } = useQuery({ queryKey: ['summ-status'], queryFn: summarizerApi.status, retry: false })
  const [video, setVideo] = useState<File[]>([])
  const [edited, setEdited] = useState<CleanerSettings | null>(null)
  const [review, setReview] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [pct, setPct] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const settings = edited ?? status?.defaults ?? null

  async function start() {
    if (!video[0] || !settings) return
    setError(null); setUploading(true); setPct(0)
    try {
      const { workspace_id, job_id } = await summarizerApi.create(video[0], settings, review, setPct)
      sessionStorage.setItem(`summ-job-${workspace_id}`, job_id)
      navigate(`/lecture-summarizer/${workspace_id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed')
      setUploading(false)
    }
  }

  return (
    <Workspace sidebar={<SummarizerSidebar><SidebarGroup title="Progress"><PhaseStepper current={0} phases={PHASES} /></SidebarGroup></SummarizerSidebar>}>
      <PageHeader
        eyebrow="Lecture Summarizer"
        title="Clean up a lecture recording."
        meta="Removes attendance, scolding, technical set-up, filler and dead air, then gives you a cleaned video with a matching transcript and topic list."
      />

      <section className="border-t py-7 first:border-t-0 first:pt-0">
        <h2 className="mb-1 text-[15px] font-semibold text-fog-100">Lecture video</h2>
        <p className="mb-4 text-[13px] leading-relaxed text-fog-500">
          MP4, MKV or MOV. Long recordings are fine — they are processed on the server, not in your browser.
        </p>
        <FileDropzone label="Video file" required accept="video/*,.mkv,.mov,.mp4" multiple={false} files={video} onChange={setVideo} />
      </section>

      <section className="border-t py-7">
        <h2 className="mb-1 text-[15px] font-semibold text-fog-100">Processing</h2>
        <p className="mb-5 text-[13px] leading-relaxed text-fog-500">
          Pipeline: Whisper word timestamps → pause splitting → rules + ModernBERT + GLiNER classification → FFmpeg cut &amp; merge.
          Classification is automatic but not infallible — turn on review to check every cut before the video is rendered.
        </p>
        <Switch
          checked={review} onCheckedChange={setReview}
          label="Review removals before cutting"
          hint="Stops after the analysis so you can restore or cut individual segments. Off = fully automatic."
          className="mb-6"
        />
        {settings ? <SettingsForm value={settings} onChange={setEdited} /> : <p className="text-[13px] text-fog-600">Loading defaults…</p>}
      </section>

      {error && <Note icon={<AlertCircle className="size-4" />} className="mb-5 border-danger/25 text-danger">{error}</Note>}
      {uploading && (
        <div className="mb-5">
          <p className="mb-2 text-[13px] text-fog-500">{pct < 100 ? `Uploading… ${pct}%` : 'Starting analysis…'}</p>
          <ProgressBar value={pct} />
        </div>
      )}

      <div className="flex items-center gap-4 border-t pt-7">
        <Button variant="primary" size="lg" onClick={start} disabled={!video.length || !settings || uploading} loading={uploading}>
          {review ? 'Analyse lecture' : 'Clean lecture'} <ArrowRight className="size-4" />
        </Button>
        {video[0] && <span className="truncate text-[12px] text-fog-600">{video[0].name} · {(video[0].size / 1e6).toFixed(0)} MB</span>}
      </div>
    </Workspace>
  )
}
