import { api } from './client'
import { useJobStream } from '@/hooks/useJobStream'

export type { JobViewState } from '@/hooks/useJobStream'

/** Streams an AV-summary job's progress (see hooks/useJobStream). */
export function useJob(
  jobId: string | null,
  opts?: { onDone?: (result: unknown) => void; onError?: (error: string) => void },
) {
  return useJobStream(jobId, api.jobEventsUrl, opts)
}
