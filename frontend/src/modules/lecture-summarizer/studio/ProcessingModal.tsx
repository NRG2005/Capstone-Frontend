import { useEffect, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { ProgressBar, Surface } from '@/components/module/primitives'
import { cn } from '@/lib/utils'
import { STEPS, type Progress } from './pipeline'
import { fmtClock } from './format'

/** Progress card shown over the module while the video is processed. The rest of the portal stays usable. */
export function ProcessingModal({ progress, startedAt }: { progress: Progress; startedAt: number }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="absolute inset-0 z-20 bg-background/80 backdrop-blur-sm" role="dialog" aria-label="Compressing video">
      <div className="sticky top-0 flex h-[calc(100vh-4rem)] items-center justify-center px-6">
        <Surface className="w-full max-w-md p-7 shadow-xl">
          <Loader2 className="mx-auto mb-4 size-10 animate-spin text-brand-400" />
          <h3 className="text-center text-[19px] font-semibold text-fog-50">Compressing Video</h3>
          <p className="mt-1.5 min-h-[2.5em] text-center text-[13px] text-fog-500">
            {progress.message || 'Initializing the compression pipeline...'}
          </p>

          <ProgressBar value={progress.percent} className="mt-4 h-2" />
          <div className="mt-2 flex justify-between text-[12px] text-fog-500">
            <span>{progress.percent}%</span>
            <span>Processing: {fmtClock((now - startedAt) / 1000)}</span>
          </div>

          <ul className="mt-5 flex flex-col gap-2.5 border-t border-ink-700 pt-5">
            {STEPS.map((label, i) => (
              <li key={label} className={cn('flex items-center gap-2.5 text-[13px]',
                i < progress.step ? 'text-fog-400' : i === progress.step ? 'font-medium text-fog-100' : 'text-fog-600')}>
                <span className={cn('flex size-4 shrink-0 items-center justify-center rounded-full border',
                  i < progress.step ? 'border-brand-400 bg-brand-400 text-white' : i === progress.step ? 'border-brand-400' : 'border-ink-700')}>
                  {i < progress.step && <Check className="size-2.5" strokeWidth={3} />}
                  {i === progress.step && <span className="size-1.5 animate-pulse rounded-full bg-brand-400" />}
                </span>
                {label}
              </li>
            ))}
          </ul>
        </Surface>
      </div>
    </div>
  )
}
