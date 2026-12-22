/** DEMO ONLY. For one lecture, replays a run already finished on a GPU, so nothing is processed here.
 *  The results are saved in data/summarizer/workspaces/demoipcv. Every other file goes through the real pipeline.
 *  To remove: delete this file and the lines that use it in CompressStudio.tsx and SummarizerSidebar.tsx. */
import { summarizerApi, type Lecture } from '../api'
import type { Progress } from './pipeline'

const DEMO_ID = 'demoipcv'
const DEMO_FILE_BYTES = 161489452   // ipcv_vad2.mp4
const UPLOAD_MS = 2500
const PROCESS_MS = 20000

const MESSAGES = [
  "Profiling the speaker's voice",
  'Finding lecture speech and breaks',
  'Cutting and re-encoding the video',
  'Preparing chapters and results',
]

export const isDemo = (id: string) => id === DEMO_ID
export const isDemoFile = (file: File) => file.size === DEMO_FILE_BYTES

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function demoUpload(onProgress: (percent: number) => void): Promise<string> {
  for (let percent = 4; percent <= 100; percent += 4) {
    await sleep(UPLOAD_MS / 25)
    onProgress(percent)
  }
  return DEMO_ID
}

/** Progress follows the time since the click, so leaving the page and coming back carries on. */
export async function runDemo(startedAt: number, options: {
  signal: AbortSignal
  onProgress: (progress: Progress) => void
}): Promise<{ lecture: Lecture; chapterError?: string }> {
  for (;;) {
    if (options.signal.aborted) throw new Error('stopped')
    const percent = Math.min(100, Math.round(((Date.now() - startedAt) / PROCESS_MS) * 100))
    const step = percent < 25 ? 0 : percent < 60 ? 1 : percent < 90 ? 2 : 3
    options.onProgress({ percent, step, message: MESSAGES[step] })
    if (percent === 100) break
    await sleep(250)
  }
  return { lecture: await summarizerApi.get(DEMO_ID) }
}
