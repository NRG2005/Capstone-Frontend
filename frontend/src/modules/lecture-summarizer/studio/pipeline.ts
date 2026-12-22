import { summarizerApi, type Lecture } from '../api'

/** Runs the real lecture pipeline behind the "Compress Video" button:
 *  analyse → cut the non-lecture parts → compress → chapters. Steps already done are skipped. */

export type Stage = 'analyze' | 'render' | 'compress' | 'topics'
export type Jobs = Partial<Record<Stage, string>>
export interface Progress { percent: number; step: number; message: string }

export const COMPRESSED = 'lecture_cleaned_compressed.mp4'
export const STEPS = [
  'Profiling voice type & median pitch (Hz)',
  'Analyzing audio track & speech boundaries',
  'Optimizing video bitrate encoding',
  'Finalizing compressed video package',
]
const RANGE: Record<Stage, [number, number]> = { analyze: [0, 60], render: [60, 80], compress: [80, 90], topics: [90, 100] }

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

class Stopped extends Error {}
export const isStopped = (e: unknown) => e instanceof Stopped

/** The chapter generator aims for 7-15 minute topics; on anything shorter it invents them. */
const MIN_CHAPTER_VIDEO_SEC = 7 * 60

/** Only the configured model: the smaller ones tried here made up timestamps. */
async function checkTopicsModel() {
  const { ollama } = await summarizerApi.status()
  if (!ollama.reachable) throw new Error('Ollama is not running')
  if (!ollama.model_available) throw new Error(`the ${ollama.model} model is not installed (run: ollama pull ${ollama.model})`)
}

export async function runPipeline(wid: string, jobs: Jobs, options: {
  signal: AbortSignal
  onJob: (stage: Stage, jobId: string) => void
  onProgress: (progress: Progress) => void
}): Promise<{ lecture: Lecture; chapterError?: string }> {
  const { signal, onJob, onProgress } = options
  const check = () => { if (signal.aborted) throw new Stopped() }

  /** Follows a job to the end, starting it if there is none (or the server forgot it after a restart). */
  const follow = async (stage: Stage, start: () => Promise<{ job_id: string }>) => {
    let id = jobs[stage]
    if (id) {
      const known = await summarizerApi.job(id).catch(() => null)
      if (!known || known.status === 'error') id = undefined
    }
    if (!id) {
      check()
      id = (await start()).job_id
      jobs[stage] = id
      onJob(stage, id)
    }
    for (;;) {
      check()
      const job = await summarizerApi.job(id)
      if (job.status === 'error') throw new Error(job.error || 'Processing failed')
      const [low, high] = RANGE[stage]
      const step = stage === 'analyze' ? (job.progress < 20 ? 0 : 1) : stage === 'topics' ? 3 : 2
      onProgress({ percent: Math.round(low + ((high - low) * job.progress) / 100), step, message: job.message })
      if (job.status === 'done') return
      await sleep(1500)
    }
  }

  await sleep(0)   // lets React cancel a duplicate run before anything is started
  check()
  let lecture = await summarizerApi.get(wid)
  if (!lecture.analyzed) {
    await follow('analyze', () => summarizerApi.reanalyze(wid, {}, false, true))
    lecture = await summarizerApi.get(wid)
  }
  if (!lecture.rendered) {
    await follow('render', () => summarizerApi.render(wid))
    lecture = await summarizerApi.get(wid)
  }
  if (!lecture.outputs[COMPRESSED]) await follow('compress', () => summarizerApi.compress(wid))

  let chapterError: string | undefined
  if (!lecture.has_topics && (lecture.cleaned_info?.duration_sec ?? 0) >= MIN_CHAPTER_VIDEO_SEC) {
    try {
      await checkTopicsModel()
      await follow('topics', () => summarizerApi.topics(wid))
    } catch (e) {
      if (isStopped(e)) throw e
      chapterError = e instanceof Error ? e.message : String(e)
    }
  }
  check()
  return { lecture: await summarizerApi.get(wid), chapterError }
}

/** Exact size of a stored video, read from the header of a one-byte range request. */
export async function fileBytes(url: string): Promise<number> {
  const res = await fetch(url, { headers: { Range: 'bytes=0-0' } })
  const total = res.headers.get('content-range')?.split('/')[1]
  await res.arrayBuffer()
  if (!total) throw new Error('Could not read the file size')
  return Number(total)
}
