import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, ArrowRight, Film, RefreshCw } from 'lucide-react'
import { useJobStream } from '@/hooks/useJobStream'
import { Workspace, PageHeader, PhaseStepper, SidebarGroup, LoadingScreen, ErrorScreen } from '@/components/module/ModuleShell'
import { Button, Badge, Note, ProgressBar, Stat, Surface } from '@/components/module/primitives'
import { LogConsole } from '@/components/module/LogConsole'
import { Expander } from '@/components/module/Accordion'
import { Switch } from '@/components/module/Switch'
import { SummarizerSidebar } from '../components/SummarizerSidebar'
import { SettingsForm } from '../components/SettingsForm'
import { TimelineBar } from '../components/TimelineBar'
import { ReviewTable } from '../components/ReviewTable'
import { ResultsPanel } from '../components/ResultsPanel'
import { TopicsPanel } from '../components/TopicsPanel'
import { fmtMinutes, LABEL_STYLE, summarizerApi, type CleanerSettings } from '../api'
import { PHASES } from './SummarizerHome'

export default function LectureWorkspace() {
  const { wid = '' } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const jobKey = `summ-job-${wid}`
  const [jobId, setJobId] = useState<string | null>(() => sessionStorage.getItem(jobKey))
  const [error, setError] = useState<string | null>(null)
  const [forceReview, setForceReview] = useState(false)
  const [tune, setTune] = useState<CleanerSettings | null>(null)
  const [retranscribe, setRetranscribe] = useState(false)

  const { data: status } = useQuery({ queryKey: ['summ-status'], queryFn: summarizerApi.status, retry: false })
  const { data: lecture, error: loadError } = useQuery({
    queryKey: ['summ-ws', wid], queryFn: () => summarizerApi.get(wid), retry: false,
    // while nothing is streaming (e.g. after a page reload mid-run), poll until the analysis lands
    refetchInterval: (q) => (!jobId && q.state.data && !q.state.data.analyzed ? 4000 : false),
  })

  const finish = () => {
    sessionStorage.removeItem(jobKey); setJobId(null)
    qc.invalidateQueries({ queryKey: ['summ-ws', wid] }); qc.invalidateQueries({ queryKey: ['summ-list'] })
  }
  const job = useJobStream(jobId, summarizerApi.eventsUrl, {
    onDone: finish,
    onError: (e) => { setError(e); finish() },
  })

  useEffect(() => { setJobId(sessionStorage.getItem(jobKey)); setError(null); setForceReview(false); setTune(null) }, [wid, jobKey])

  function track(id: string) { sessionStorage.setItem(jobKey, id); setJobId(id); setError(null) }

  async function render() {
    setError(null)
    try { track((await summarizerApi.render(wid)).job_id); setForceReview(false) }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not start rendering') }
  }
  async function reanalyze(settings: Partial<CleanerSettings>, retr: boolean) {
    setError(null)
    try { track((await summarizerApi.reanalyze(wid, settings, retr, true)).job_id); setForceReview(false) }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not start the analysis') }
  }

  if (loadError) return <ErrorScreen message={(loadError as Error).message} backTo="/lecture-summarizer" backLabel="Back to the lecture summarizer" />
  if (!lecture) return <LoadingScreen label="Loading lecture…" />

  const processing = !!jobId && job.status !== 'done' && job.status !== 'error'
  const rendering = processing && job.message.toLowerCase().match(/cut|encod|merg|writing|extract|render/) !== null && lecture.analyzed
  const phase = !lecture.analyzed ? (processing ? 1 : 1) : processing ? (rendering ? 3 : 1) : (lecture.rendered && !forceReview) ? 4 : 2
  const sidebar = <SummarizerSidebar><SidebarGroup title="Progress"><PhaseStepper current={phase} phases={PHASES} /></SidebarGroup></SummarizerSidebar>
  const s = lecture.summary

  // ── processing ──────────────────────────────────────────────────────────
  if (processing) {
    return (
      <Workspace sidebar={sidebar}>
        <PageHeader eyebrow="Lecture Summarizer" title={lecture.name}
          meta={lecture.video_info ? `${fmtMinutes(lecture.video_info.duration_sec)} · ${lecture.video_info.size_mb} MB` : undefined} />
        <Surface className="p-6">
          <p className="mb-3 text-[13px] text-fog-400">{job.message || 'Starting…'}</p>
          <ProgressBar value={job.progress} />
          <LogConsole lines={job.log} className="mt-6 max-h-[360px]" />
        </Surface>
      </Workspace>
    )
  }

  // ── not analysed (interrupted / failed) ─────────────────────────────────
  if (!lecture.analyzed) {
    return (
      <Workspace sidebar={sidebar}>
        <PageHeader eyebrow="Lecture Summarizer" title={lecture.name} />
        <Note icon={<AlertCircle className="size-4" />} className={error ? 'mb-5 border-danger/25 text-danger' : 'mb-5'}>
          {error ?? 'The analysis of this lecture did not finish (the server may have restarted).'}
        </Note>
        <Button variant="primary" onClick={() => reanalyze({}, false)}><RefreshCw className="size-4" />Analyse again</Button>
      </Workspace>
    )
  }

  // ── results ─────────────────────────────────────────────────────────────
  if (lecture.rendered && !forceReview) {
    return (
      <Workspace sidebar={sidebar} wide>
        <PageHeader eyebrow="Lecture Summarizer" title={lecture.name} meta="Cleaned lecture ready."
          actions={<Badge tone="teal">Cleaned</Badge>} />
        {error && <Note icon={<AlertCircle className="size-4" />} className="mb-5 border-danger/25 text-danger">{error}</Note>}
        <div className="flex flex-col gap-6">
          <ResultsPanel lecture={lecture} onBackToReview={() => setForceReview(true)} />
          <TopicsPanel lecture={lecture} status={status} />
        </div>
      </Workspace>
    )
  }

  // ── review ──────────────────────────────────────────────────────────────
  const profile = lecture.speaker_profile
  const settings = tune ?? lecture.config
  return (
    <Workspace sidebar={sidebar} wide>
      <PageHeader eyebrow="Lecture Summarizer — review" title={lecture.name}
        meta="Check what will be cut. Restore anything that was removed by mistake, then render the cleaned lecture."
        actions={<Button variant="primary" size="lg" onClick={render}>Render cleaned lecture <ArrowRight className="size-4" /></Button>} />

      {error && <Note icon={<AlertCircle className="size-4" />} className="mb-5 border-danger/25 text-danger">{error}</Note>}
      {lecture.warning && <Note className="mb-5 border-warn/30">{lecture.warning}</Note>}

      {s && (
        <Surface className="mb-6 p-6">
          <div className="mb-6 grid grid-cols-2 gap-6 sm:grid-cols-4">
            <Stat value={fmtMinutes(s.original_sec)} label="Original" />
            <Stat value={fmtMinutes(s.kept_sec)} label="Kept" tone="accent" />
            <Stat value={fmtMinutes(s.removed_sec)} label="Removed" />
            <Stat value={`${s.percent_shorter}%`} label="Shorter" />
          </div>
          <TimelineBar summary={s} />
          {lecture.by_label && (
            <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
              {lecture.by_label.map((b) => (
                <Badge key={b.label} tone={LABEL_STYLE[b.label]?.tone ?? 'neutral'}>
                  {LABEL_STYLE[b.label]?.name ?? b.label}: {b.segments} · {b.minutes} min
                </Badge>
              ))}
            </div>
          )}
        </Surface>
      )}

      {profile && (
        <Expander className="mb-6" title="Speaker profile" meta={`${profile.voice_type} voice · ${profile.median_pitch_hz.toFixed(0)} Hz`}>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            <Stat value={profile.voice_type} label="Voice type" />
            <Stat value={`${profile.snr_db.toFixed(0)} dB`} label="Signal / noise" />
            <Stat value={`${profile.median_pitch_hz.toFixed(0)} Hz`} label="Median pitch" />
            <Stat value={`${profile.speaking_rate_wpm.toFixed(0)}`} label="Words / min" />
            <Stat value={profile.vad_threshold.toFixed(2)} label="VAD threshold" />
            <Stat value={`${profile.speech_pad_ms} ms`} label="Speech padding" />
            <Stat value={`${profile.min_silence_ms} ms`} label="Min. silence" />
            <Stat value={`${profile.pitch_variability.toFixed(0)} Hz`} label="Pitch variability" />
          </div>
        </Expander>
      )}

      <Surface className="mb-6 p-6">
        <h3 className="mb-1 text-[15px] font-semibold text-fog-100">Removal log</h3>
        <p className="mb-5 text-[13px] text-fog-500">Every transcript segment, with the decision the classifier made. Changes apply when you render.</p>
        <ReviewTable lecture={lecture} />
      </Surface>

      <Expander
        className="mb-8" icon={<Film className="size-4" />} title="Re-run the analysis with different settings"
        meta="the transcript is cached — no re-transcription unless you ask"
      >
        {settings && <SettingsForm value={settings} onChange={setTune} showTranscription />}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t pt-5">
          <Switch checked={retranscribe} onCheckedChange={setRetranscribe} label="Transcribe again"
                  hint="Needed after changing the Whisper model, language or VAD settings." />
          <Button variant="outline" onClick={() => reanalyze(settings ?? {}, retranscribe)}>
            <RefreshCw className="size-4" />Re-run analysis
          </Button>
        </div>
      </Expander>

      <div className="flex items-center gap-4 border-t pt-7">
        <Button variant="primary" size="lg" onClick={render}>Render cleaned lecture <ArrowRight className="size-4" /></Button>
        <Button variant="ghost" onClick={() => navigate('/lecture-summarizer')}>Cancel</Button>
        {lecture.rendered && <Button variant="ghost" onClick={() => setForceReview(false)}>Back to results</Button>}
      </div>
    </Workspace>
  )
}
