import { useQuery } from '@tanstack/react-query'
import { Mic2 } from 'lucide-react'
import { apiUrl } from '@/config/api'
import { cn } from '@/lib/utils'

interface VoiceStatus {
  active_backend: 'teacher' | 'edge'
  teacher: { files_present: boolean; loaded: boolean; device: string | null; error: string | null }
}

/** Shows which voice will narrate the video — the teacher's cloned voice, or the Edge fallback. */
export function VoiceBadge() {
  const { data } = useQuery({
    queryKey: ['voice-status'],
    queryFn: async (): Promise<VoiceStatus> => (await fetch(apiUrl('/api/voice/status'))).json(),
    refetchInterval: 20000, retry: false,
  })
  if (!data) return null
  const teacher = data.active_backend === 'teacher'
  return (
    <div className="px-1">
      <div className="flex items-center gap-2">
        <Mic2 className={cn('size-3 shrink-0', teacher ? 'text-lagoon-400' : 'text-warn')} />
        <span className="flex-1 text-[11px] font-medium text-fog-400">
          {teacher ? "Teacher's voice" : 'Fallback voice (Edge)'}
        </span>
      </div>
      <p className="mt-1 text-[10px] leading-snug text-fog-600">
        {teacher
          ? data.teacher.loaded ? `Fine-tuned model ready on ${data.teacher.device}` : 'Fine-tuned model loads on first narration'
          : data.teacher.files_present ? (data.teacher.error ?? 'Teacher model could not be used') : 'Teacher model files not found in models/teacher_voice'}
      </p>
    </div>
  )
}
