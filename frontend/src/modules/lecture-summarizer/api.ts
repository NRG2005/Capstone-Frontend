import { API, apiUrl } from '@/config/api'

const BASE = apiUrl(API.summarizer)

export interface Thresholds { scolding: number; attendance: number; tech_setup: number; off_topic_boundary: number; filler: number }

export interface CleanerSettings {
  whisper_model: string
  language: string | null
  vad_threshold_default: number
  min_silence_sec: number
  mid_sentence_pause_sec: number
  boundary_window_min: number
  min_segment_duration_sec: number
  merge_gap_sec: number
  segment_padding_sec: number
  use_gpu_encoding: boolean
  video_crf: number
  vad_threshold: number | null
  speech_pad_ms: number | null
  thresholds: Thresholds
}

export interface RuntimeStatus {
  runtime: { cuda: boolean; device: string; device_name: string | null; nvenc: boolean; ffmpeg: boolean }
  ollama: { reachable: boolean; model: string; model_available: boolean; base_url: string; models: string[] }
  defaults: CleanerSettings
}

export interface SpeakerProfile {
  rms_speech_db: number; rms_noise_db: number; snr_db: number; median_pitch_hz: number; pitch_variability: number
  speaking_rate_wpm: number; vad_threshold: number; speech_pad_ms: number; min_silence_ms: number; voice_type: string
}

export interface RemovedSection { start: number; end: number; seconds: number; reason: string }
export interface Summary {
  removed_sections: RemovedSection[]; kept_sec: number; removed_sec: number; original_sec: number
  keep_blocks: number; percent_shorter: number
}
export interface RemovalEntry {
  id: number; start: number; end: number; label: string; text: string; classifier: string | null; confidence: number | null
}
export interface Topic { name: string; start: string; end: string; minutes: number; balanced: boolean }
export interface VideoInfo { duration_sec: number; size_mb: number; bitrate_mbps: number; video: { width: number; height: number; codec: string } | null }

export interface Lecture {
  id: string; name: string; created_at: number | null
  analyzed: boolean; rendered: boolean; review: boolean
  video_info: VideoInfo | null; cleaned_info: VideoInfo | null
  speaker_profile: SpeakerProfile | null; config: CleanerSettings | null
  summary: Summary | null; by_label: { label: string; segments: number; minutes: number }[] | null
  outputs: Record<string, boolean>
  overrides: { restore: number[]; remove: number[] }
  has_topics: boolean
  removal_log?: RemovalEntry[]; lecture_segments?: number; total_segments?: number
  topics?: { model: string; seconds: number; topics: Topic[] }
  warning?: string
}

export interface JobSnapshot { status: string; progress: number; message: string; error: string | null }
export interface Segment { id: number; start: number; end: number; label: string; text: string }

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: init?.body instanceof FormData || !init?.body ? undefined : { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) {
    let detail = res.statusText
    try { const b = await res.json(); detail = typeof b.detail === 'string' ? b.detail : JSON.stringify(b.detail ?? b) } catch { /* no body */ }
    throw new Error(detail)
  }
  return res.json()
}
const post = (body?: unknown): RequestInit => ({ method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })

export const summarizerApi = {
  status: () => req<RuntimeStatus>('/status'),
  list: () => req<Lecture[]>('/workspaces'),
  get: (id: string) => req<Lecture>(`/workspaces/${id}`),
  remove: (id: string) => req<{ ok: boolean }>(`/workspaces/${id}`, { method: 'DELETE' }),
  segments: (id: string, label = 'lecture') => req<Segment[]>(`/workspaces/${id}/segments?label=${label}`),
  setOverrides: (id: string, restore: number[], remove: number[]) =>
    req<Lecture>(`/workspaces/${id}/overrides`, post({ restore, remove })),
  render: (id: string) => req<{ job_id: string }>(`/workspaces/${id}/render`, post()),
  reanalyze: (id: string, settings: Partial<CleanerSettings>, retranscribe: boolean, review: boolean) =>
    req<{ job_id: string }>(`/workspaces/${id}/reanalyze`, post({ settings, retranscribe, review })),
  compress: (id: string) => req<{ job_id: string }>(`/workspaces/${id}/compress`, post()),
  topics: (id: string, model?: string) => req<{ job_id: string }>(`/workspaces/${id}/topics`, post({ model: model || null })),
  publish: (id: string, body: { course_id: string; doc_type: string; title?: string }) =>
    req<{ ok: boolean; chunks: number }>(`/workspaces/${id}/publish`, post(body)),
  fileUrl: (id: string, name: string, download = false) => `${BASE}/workspaces/${id}/files/${name}${download ? '?download=true' : ''}`,
  eventsUrl: (jobId: string) => `${BASE}/jobs/${jobId}/events`,
  job: (jobId: string) => req<JobSnapshot>(`/jobs/${jobId}`),

  /** Multipart upload with progress (fetch cannot report upload progress). */
  create(file: File, settings: Partial<CleanerSettings>, review: boolean, onProgress: (pct: number) => void) {
    return new Promise<{ workspace_id: string; job_id: string }>((resolve, reject) => {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('settings', JSON.stringify(settings))
      fd.append('review', String(review))
      const xhr = new XMLHttpRequest()
      xhr.open('POST', `${BASE}/workspaces`)
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100))
      xhr.onload = () => {
        try {
          const body = JSON.parse(xhr.responseText)
          if (xhr.status >= 200 && xhr.status < 300) resolve(body)
          else reject(new Error(typeof body.detail === 'string' ? body.detail : 'Upload failed'))
        } catch { reject(new Error(`Upload failed (${xhr.status})`)) }
      }
      xhr.onerror = () => reject(new Error('Could not reach the server'))
      xhr.send(fd)
    })
  },
}

export function fmtTime(t: number): string {
  const s = Math.max(0, Math.floor(t))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
}

export function fmtMinutes(sec: number): string {
  const m = sec / 60
  return m >= 60 ? `${Math.floor(m / 60)}h ${Math.round(m % 60)}m` : `${m.toFixed(1)} min`
}

export const LABEL_STYLE: Record<string, { name: string; tone: 'danger' | 'amber' | 'violet' | 'teal' | 'muted' | 'neutral' }> = {
  scolding: { name: 'Scolding', tone: 'danger' },
  attendance: { name: 'Attendance', tone: 'amber' },
  tech_setup: { name: 'Tech setup', tone: 'violet' },
  off_topic_boundary: { name: 'Off-topic', tone: 'teal' },
  filler: { name: 'Filler', tone: 'muted' },
  lecture: { name: 'Lecture', tone: 'neutral' },
}
