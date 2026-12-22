import * as React from 'react'
import { cn } from '@/lib/utils'

export function MetricBox({ label, value, sub, accent, highlight }: {
  label: string; value: React.ReactNode; sub?: React.ReactNode; accent?: boolean; highlight?: boolean
}) {
  return (
    <div className={cn('rounded-md border px-3.5 py-3', highlight ? 'border-brand-400/40 bg-brand-400/10' : 'border-ink-700')}>
      <span className="eyebrow">{label}</span>
      <div className={cn('mt-1.5 break-words text-[19px] font-semibold leading-tight', accent ? 'text-brand-400' : 'text-fog-50')}>{value}</div>
      {sub && <span className="mt-1 block text-[11px] text-fog-600">{sub}</span>}
    </div>
  )
}
