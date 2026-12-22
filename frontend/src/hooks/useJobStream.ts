import { useEffect, useRef, useState } from 'react'

/** Server-sent job progress (see backend/jobs.py `sse_events`). */
export interface JobSnapshot {
  id: string
  kind: string
  status: 'queued' | 'running' | 'done' | 'error'
  progress: number
  message: string
  new_log: string[]
  log_len: number
  result: unknown
  error: string | null
  traceback: string | null
}

export interface JobViewState {
  status: JobSnapshot['status'] | 'idle'
  progress: number
  message: string
  log: string[]
  result: unknown
  error: string | null
  traceback: string | null
}

const IDLE: JobViewState = {
  status: 'idle', progress: 0, message: '', log: [], result: null, error: null, traceback: null,
}

/**
 * Streams a job's progress via SSE. `onDone` / `onError` fire exactly once per job — use them for
 * one-shot side effects such as refetching the session.
 */
export function useJobStream(
  jobId: string | null,
  eventsUrl: (jobId: string) => string,
  opts?: { onDone?: (result: unknown) => void; onError?: (error: string) => void },
) {
  const [state, setState] = useState<JobViewState>(IDLE)
  const firedRef = useRef(false)
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const urlRef = useRef(eventsUrl)
  useEffect(() => { urlRef.current = eventsUrl })

  useEffect(() => {
    if (!jobId) { setState(IDLE); return }
    firedRef.current = false
    setState({ ...IDLE, status: 'queued' })

    const es = new EventSource(urlRef.current(jobId))

    es.addEventListener('update', (evt) => {
      const snap: JobSnapshot = JSON.parse((evt as MessageEvent).data)
      setState((prev) => ({
        status: snap.status, progress: snap.progress, message: snap.message,
        log: snap.new_log.length ? [...prev.log, ...snap.new_log] : prev.log,
        result: snap.result, error: snap.error, traceback: snap.traceback,
      }))
      if (snap.status === 'done' && !firedRef.current) {
        firedRef.current = true
        optsRef.current?.onDone?.(snap.result)
        es.close()
      } else if (snap.status === 'error' && !firedRef.current) {
        firedRef.current = true
        optsRef.current?.onError?.(snap.error || 'Job failed')
        es.close()
      }
    })

    // A CLOSED stream (e.g. the job id 404s after a server restart) would otherwise leave the UI
    // on "Starting…" forever; a CONNECTING one is just a blip the browser retries on its own.
    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED && !firedRef.current) {
        firedRef.current = true
        setState((prev) => ({ ...prev, status: 'error', error: 'Lost connection to the server.' }))
        optsRef.current?.onError?.('Lost connection to the server.')
      }
    }
    return () => es.close()
  }, [jobId])

  return state
}
