import { Presentation, Shapes, Wand2 } from 'lucide-react'
import { useUIStore } from '@/modules/av-summary/store/session'
import type { Pipeline } from '@/modules/av-summary/api/types'
import { cn } from '@/modules/av-summary/lib/utils'

export const PIPELINE_META: Record<Pipeline, {
  label: string; short: string; icon: React.ReactNode; accent: string; active: string
}> = {
  full: {
    label: 'Full AI Generation', short: 'Full AI',
    icon: <Wand2 className="size-4" />,
    accent: 'text-brand-400',
    active: 'border-brand-400/35 bg-brand-400/10 text-brand-300',
  },
  slides: {
    label: 'Slides + Voiceover', short: 'Slides',
    icon: <Presentation className="size-4" />,
    accent: 'text-plum-400',
    active: 'border-plum-400/35 bg-plum-400/10 text-plum-300',
  },
  topic: {
    label: 'Topic Video', short: 'Topic',
    icon: <Shapes className="size-4" />,
    accent: 'text-lagoon-400',
    active: 'border-lagoon-400/35 bg-lagoon-400/10 text-lagoon-300',
  },
}

const ORDER: Pipeline[] = ['full', 'slides', 'topic']

export function PipelinePicker({ locked, onPick }: { locked?: boolean; onPick?: (p: Pipeline) => void }) {
  const { pipelineChoice, setPipelineChoice } = useUIStore()
  return (
    <div className="flex flex-col gap-1">
      {ORDER.map((id) => {
        const m = PIPELINE_META[id]
        const on = pipelineChoice === id
        return (
          <button
            key={id}
            disabled={locked}
            onClick={() => (onPick ? onPick(id) : setPipelineChoice(id))}
            className={cn(
              'flex items-center gap-2.5 rounded-md border px-3 py-2 text-left text-[13px] transition-all duration-150',
              on ? m.active : 'border-transparent text-fog-500 hover:bg-ink-850 hover:text-fog-200',
              locked && 'cursor-default opacity-70',
            )}
          >
            <span className={cn('shrink-0', on ? '' : 'text-fog-600')}>{m.icon}</span>
            <span className="truncate font-medium">{m.label}</span>
          </button>
        )
      })}
    </div>
  )
}
