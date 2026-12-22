import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Download, ListTree, TriangleAlert } from 'lucide-react'
import { useJobStream } from '@/hooks/useJobStream'
import { Badge, Button, Field, Input, Note, ProgressBar, Surface } from '@/components/module/primitives'
import { LogConsole } from '@/components/module/LogConsole'
import { summarizerApi, type Lecture, type RuntimeStatus } from '../api'

/** 7–15 minute topic segmentation of the cleaned transcript (local Ollama model). */
export function TopicsPanel({ lecture, status }: { lecture: Lecture; status?: RuntimeStatus }) {
  const qc = useQueryClient()
  const [jobId, setJobId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [model, setModel] = useState('')
  const job = useJobStream(jobId, summarizerApi.eventsUrl, {
    onDone: () => { setJobId(null); qc.invalidateQueries({ queryKey: ['summ-ws', lecture.id] }) },
    onError: (e) => { setError(e); setJobId(null) },
  })
  const running = !!jobId
  const ollama = status?.ollama
  const topics = lecture.topics?.topics ?? []

  async function start() {
    setError(null)
    try { setJobId((await summarizerApi.topics(lecture.id, model.trim() || undefined)).job_id) }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not start topic generation') }
  }

  return (
    <Surface className="p-6">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h3 className="flex items-center gap-2 text-[15px] font-semibold text-fog-100"><ListTree className="size-4 text-brand-400" />Lecture topics</h3>
          <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-fog-500">
            Splits the cleaned lecture into coarse 7–15 minute topics with timestamps — for navigation in the video player and for retrieval.
          </p>
        </div>
        {topics.length > 0 && (
          <a href={summarizerApi.fileUrl(lecture.id, 'topics.txt', true)}>
            <Button size="sm" variant="outline"><Download className="size-3.5" />topics.txt</Button>
          </a>
        )}
      </div>

      {ollama && !ollama.reachable && (
        <Note icon={<TriangleAlert className="size-4" />} className="mb-4 border-warn/30">
          Ollama is not reachable at <code>{ollama.base_url}</code>. Start it (<code>ollama serve</code>) and pull the model
          (<code>ollama pull {ollama.model}</code>) to generate topics.
        </Note>
      )}
      {ollama?.reachable && !ollama.model_available && !model && (
        <Note icon={<TriangleAlert className="size-4" />} className="mb-4 border-warn/30">
          The default model <code>{ollama.model}</code> is not installed. Pull it (<code>ollama pull {ollama.model}</code>) or choose an installed one below.
        </Note>
      )}

      {running ? (
        <div>
          <p className="mb-2 text-[13px] text-fog-500">{job.message || 'Starting…'}</p>
          <ProgressBar value={job.progress} />
          <LogConsole lines={job.log} className="mt-4 max-h-48" />
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Ollama model" hint={ollama ? `Default: ${ollama.model}` : undefined}>
            <Input list="ollama-models" placeholder={ollama?.model ?? 'llama3.1:8b'} value={model} onChange={(e) => setModel(e.target.value)} className="w-56" />
            <datalist id="ollama-models">{ollama?.models.map((m) => <option key={m} value={m} />)}</datalist>
          </Field>
          <Button variant="primary" onClick={start}>{topics.length ? 'Regenerate topics' : 'Generate topics'}</Button>
        </div>
      )}
      {error && <Note className="mt-4 border-danger/25 text-danger">{error}</Note>}

      {topics.length > 0 && !running && (
        <ol className="mt-6 flex flex-col divide-y overflow-hidden rounded-lg border">
          {topics.map((t, i) => (
            <li key={i} className="flex items-center gap-4 bg-card px-4 py-3">
              <span className="display w-7 shrink-0 text-[18px] text-ink-600">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-fog-100">{t.name}</p>
                <p className="font-mono text-[11px] text-fog-500">{t.start} – {t.end}</p>
              </div>
              <Badge tone={t.balanced ? 'teal' : 'amber'}>{t.minutes} min</Badge>
            </li>
          ))}
        </ol>
      )}
      {lecture.topics && !running && (
        <p className="mt-3 text-[11px] text-fog-600">Generated with {lecture.topics.model} in {lecture.topics.seconds}s.</p>
      )}
    </Surface>
  )
}
