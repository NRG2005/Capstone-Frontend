import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, BookOpenCheck, Download, FileAudio, FileJson, FileText, Film, Minimize2, UserRound } from 'lucide-react'
import { apiUrl } from '@/config/api'
import { useJobStream } from '@/hooks/useJobStream'
import { Badge, Button, Field, Note, ProgressBar, Select, Stat, Surface } from '@/components/module/primitives'
import { fmtMinutes, summarizerApi, type Lecture } from '../api'

const DOWNLOADS: { file: string; label: string; icon: React.ReactNode; hint: string }[] = [
  { file: 'lecture_cleaned.mp4', label: 'Cleaned video', icon: <Film className="size-4" />, hint: 'MP4 with the removed sections cut out' },
  { file: 'lecture_cleaned_compressed.mp4', label: 'Compressed video', icon: <Minimize2 className="size-4" />, hint: '300 kbps copy — much smaller' },
  { file: 'lecture_cleaned_audio.wav', label: 'Cleaned audio', icon: <FileAudio className="size-4" />, hint: '16 kHz mono WAV' },
  { file: 'transcript.txt', label: 'Transcript (TXT)', icon: <FileText className="size-4" />, hint: 'Timestamps refer to the cleaned video' },
  { file: 'transcript.json', label: 'Transcript (JSON)', icon: <FileJson className="size-4" />, hint: 'With word-level timestamps' },
  { file: 'speaker_profile.json', label: 'Speaker profile', icon: <UserRound className="size-4" />, hint: 'Loudness, pitch, VAD settings' },
  { file: 'removed_segments.txt', label: 'Removal log', icon: <Archive className="size-4" />, hint: 'Everything that was cut, and why' },
]

export function ResultsPanel({ lecture, onBackToReview }: { lecture: Lecture; onBackToReview: () => void }) {
  const qc = useQueryClient()
  const [jobId, setJobId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [useCompressed, setUseCompressed] = useState(false)
  const [course, setCourse] = useState('responsible_ai')
  const [docType, setDocType] = useState('transcript')
  const [publishMsg, setPublishMsg] = useState<string | null>(null)
  const [publishing, setPublishing] = useState(false)

  const job = useJobStream(jobId, summarizerApi.eventsUrl, {
    onDone: () => { setJobId(null); setUseCompressed(true); qc.invalidateQueries({ queryKey: ['summ-ws', lecture.id] }) },
    onError: (e) => { setError(e); setJobId(null) },
  })
  const { data: courses } = useQuery({
    queryKey: ['rag-courses'],
    queryFn: async (): Promise<{ course_id: string; name?: string }[]> => (await (await fetch(apiUrl('/api/courses'))).json()).courses ?? [],
    retry: false,
  })

  const video = lecture.outputs['lecture_cleaned_compressed.mp4'] && useCompressed ? 'lecture_cleaned_compressed.mp4' : 'lecture_cleaned.mp4'
  const s = lecture.summary
  const orig = lecture.video_info, clean = lecture.cleaned_info

  async function compress() {
    setError(null)
    try { setJobId((await summarizerApi.compress(lecture.id)).job_id) }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not start compression') }
  }

  async function publish() {
    setPublishing(true); setPublishMsg(null); setError(null)
    try {
      const r = await summarizerApi.publish(lecture.id, { course_id: course, doc_type: docType })
      setPublishMsg(`Added to the ${course} knowledge base (${r.chunks} chunks) — the chatbot can now answer from this lecture.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not publish the transcript') }
    finally { setPublishing(false) }
  }

  return (
    <div className="flex flex-col gap-6">
      <Surface className="overflow-hidden">
        <video key={video} controls preload="metadata" className="aspect-video w-full bg-black" src={summarizerApi.fileUrl(lecture.id, video)} />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3">
          <div className="flex items-center gap-2 text-[12px] text-fog-500">
            Playing <Badge tone="neutral">{video === 'lecture_cleaned.mp4' ? 'cleaned video' : 'compressed copy'}</Badge>
            {lecture.outputs['lecture_cleaned_compressed.mp4'] && (
              <button className="font-medium text-brand-400 hover:underline" onClick={() => setUseCompressed(!useCompressed)}>
                switch to {useCompressed ? 'cleaned' : 'compressed'}
              </button>
            )}
          </div>
          <Button size="sm" variant="ghost" onClick={onBackToReview}>Back to review</Button>
        </div>
      </Surface>

      {s && (
        <Surface className="grid grid-cols-2 gap-6 p-6 sm:grid-cols-4">
          <Stat value={fmtMinutes(s.original_sec)} label="Original" />
          <Stat value={fmtMinutes(s.kept_sec)} label="Cleaned" tone="accent" />
          <Stat value={`${s.percent_shorter}%`} label="Shorter" />
          <Stat value={clean ? `${clean.size_mb} MB` : '—'} label={orig ? `of ${orig.size_mb} MB` : 'Size'} />
        </Surface>
      )}

      <Surface className="p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-[15px] font-semibold text-fog-100">Downloads</h3>
            <p className="mt-1 text-[13px] text-fog-500">Every file the notebook produced.</p>
          </div>
          {!lecture.outputs['lecture_cleaned_compressed.mp4'] && !jobId && (
            <Button size="sm" variant="outline" onClick={compress}><Minimize2 className="size-3.5" />Create compressed copy</Button>
          )}
        </div>
        {jobId && (
          <div className="mb-4">
            <p className="mb-2 text-[13px] text-fog-500">{job.message || 'Compressing…'}</p>
            <ProgressBar value={job.progress} />
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {DOWNLOADS.filter((d) => lecture.outputs[d.file]).map((d) => (
            <a key={d.file} href={summarizerApi.fileUrl(lecture.id, d.file, true)}
               className="group flex items-center gap-3 rounded-md border bg-card px-4 py-3 transition-colors hover:border-brand-400/50 hover:bg-muted/50">
              <span className="text-fog-500 group-hover:text-brand-400">{d.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-fog-100">{d.label}</span>
                <span className="block truncate text-[11px] text-fog-600">{d.hint}</span>
              </span>
              <Download className="size-3.5 text-fog-600 group-hover:text-brand-400" />
            </a>
          ))}
        </div>
      </Surface>

      <Surface className="p-6">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold text-fog-100"><BookOpenCheck className="size-4 text-brand-400" />Use in the course</h3>
        <p className="mb-4 mt-1 max-w-xl text-[13px] leading-relaxed text-fog-500">
          Add the cleaned transcript to a course's knowledge base so the chatbot and voice agent can answer questions from this lecture.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Course">
            <Select value={course} onChange={(e) => setCourse(e.target.value)} className="w-56">
              {(courses?.length ? courses : [{ course_id: 'responsible_ai' }, { course_id: 'image_processing' }]).map((c) =>
                <option key={c.course_id} value={c.course_id}>{c.name ?? c.course_id}</option>)}
            </Select>
          </Field>
          <Field label="Document type">
            <Select value={docType} onChange={(e) => setDocType(e.target.value)} className="w-44">
              {['transcript', 'notes', 'textbook', 'slides'].map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Field>
          <Button variant="primary" onClick={publish} loading={publishing}>Add transcript to knowledge base</Button>
        </div>
        {publishMsg && <Note className="mt-4 border-ok/30 text-ok">{publishMsg}</Note>}
      </Surface>

      {error && <Note className="border-danger/25 text-danger">{error}</Note>}
    </div>
  )
}
