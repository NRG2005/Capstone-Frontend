import type { Summary } from '../api'
import { fmtTime, LABEL_STYLE } from '../api'

const BAR: Record<string, string> = {
  scolding: 'bg-danger', attendance: 'bg-brand-400', tech_setup: 'bg-plum-400',
  off_topic_boundary: 'bg-lagoon-400', filler: 'bg-fog-600', 'silence/vad': 'bg-ink-600',
}

/** The whole lecture as one bar: kept time in brand blue, each removed block coloured by the reason. */
export function TimelineBar({ summary }: { summary: Summary }) {
  const total = summary.original_sec || 1
  return (
    <div>
      <div className="relative h-7 w-full overflow-hidden rounded-md border bg-brand-400/15">
        {summary.removed_sections.map((r, i) => {
          const first = r.reason.split(',')[0].trim()
          return (
            <div
              key={i}
              className={`absolute top-0 h-full min-w-[2px] ${BAR[first] ?? 'bg-ink-600'}`}
              style={{ left: `${(r.start / total) * 100}%`, width: `${((r.end - r.start) / total) * 100}%` }}
              title={`Removed ${fmtTime(r.start)} – ${fmtTime(r.end)} (${r.seconds.toFixed(0)} s) · ${r.reason}`}
            />
          )
        })}
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-fog-600">
        <span>0:00</span><span>{fmtTime(total / 2)}</span><span>{fmtTime(total)}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-fog-500">
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-brand-400/40" />Kept</span>
        {['scolding', 'attendance', 'tech_setup', 'off_topic_boundary', 'filler', 'silence/vad'].map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`size-2 rounded-sm ${BAR[k]}`} />{LABEL_STYLE[k]?.name ?? 'Silence / no speech'}
          </span>
        ))}
      </div>
    </div>
  )
}
