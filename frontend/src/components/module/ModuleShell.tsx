import * as React from 'react'
import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

/* Shared frame for the tool modules (AV summary, lecture summarizer): a secondary side panel
   next to the page content, sized to sit inside the portal's main area (below its 4rem header). */

const FILL = 'min-h-[calc(100vh-4rem)]'

// ── Workspace frame ──────────────────────────────────────────────────────
export function Workspace({ sidebar, children, wide }: {
  sidebar?: React.ReactNode; children: React.ReactNode; wide?: boolean
}) {
  return (
    <div className={cn('flex w-full bg-background', FILL)}>
      {sidebar}
      <div className="min-w-0 flex-1">
        <div className={cn('mx-auto px-8 py-10 lg:px-12', wide ? 'max-w-6xl' : 'max-w-4xl')}>{children}</div>
      </div>
    </div>
  )
}

export function ModuleSidebar({ title, subtitle, icon, children, footer }: {
  title: string; subtitle?: string; icon?: React.ReactNode; children?: React.ReactNode; footer?: React.ReactNode
}) {
  return (
    <aside className="sticky top-0 flex h-[calc(100vh-4rem)] w-[272px] shrink-0 flex-col self-start border-r bg-card">
      <div className="flex shrink-0 items-center gap-3 border-b px-5 py-4">
        {icon && (
          <span className="flex size-9 items-center justify-center rounded-md bg-primary/10 text-primary">{icon}</span>
        )}
        <div className="min-w-0">
          <h2 className="truncate text-[15px] font-semibold leading-tight text-foreground">{title}</h2>
          {subtitle && <p className="truncate text-[11px] text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      <div className="scrollbar-thin flex flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">{children}</div>
      {footer && <div className="flex shrink-0 flex-col gap-3 border-t p-4">{footer}</div>}
    </aside>
  )
}

export function SidebarGroup({ title, children, className }: {
  title?: string; children: React.ReactNode; className?: string
}) {
  return (
    <section className={cn('flex flex-col gap-2.5', className)}>
      {title && <h2 className="eyebrow">{title}</h2>}
      {children}
    </section>
  )
}

// ── Page header ──────────────────────────────────────────────────────────
export function PageHeader({ eyebrow, title, meta, actions }: {
  eyebrow?: string; title: React.ReactNode; meta?: React.ReactNode; actions?: React.ReactNode
}) {
  return (
    <header className="mb-8 flex items-end justify-between gap-6">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2.5">{eyebrow}</p>}
        <h1 className="display text-[clamp(1.5rem,3vw,2rem)] text-fog-50">{title}</h1>
        {meta && <p className="mt-2.5 text-[13px] text-fog-500">{meta}</p>}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </header>
  )
}

// ── Phase stepper ────────────────────────────────────────────────────────
export function PhaseStepper({ current, phases = ['Upload', 'Review', 'Render', 'Done'] }: {
  current: number; phases?: readonly string[]
}) {
  return (
    <ol className="flex flex-col gap-0.5">
      {phases.map((label, i) => {
        const done = i < current
        const active = i === current
        return (
          <li key={label} className="flex items-center gap-2.5 py-1">
            <span className={cn(
              'flex size-[18px] shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold transition-colors',
              done && 'border-brand-400/40 bg-brand-400/15 text-brand-400',
              active && 'border-brand-400 bg-brand-400 text-ink-950',
              !done && !active && 'border-ink-700 bg-ink-850 text-fog-600',
            )}>
              {done ? <Check className="size-2.5" strokeWidth={3} /> : i + 1}
            </span>
            <span className={cn(
              'text-[13px] transition-colors',
              active ? 'font-medium text-fog-100' : done ? 'text-fog-400' : 'text-fog-600',
            )}>
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

// ── Full-area states ─────────────────────────────────────────────────────
export function LoadingScreen({ label = 'Loading' }: { label?: string }) {
  return (
    <div className={cn('flex w-full flex-col items-center justify-center gap-4 bg-background', FILL)}>
      <div className="size-6 animate-spin rounded-full border-2 border-ink-700 border-t-brand-400" />
      <span className="text-[13px] text-fog-500">{label}</span>
    </div>
  )
}

export function ErrorScreen({ message, backTo = '/', backLabel = 'Back to start' }: {
  message: string; backTo?: string; backLabel?: string
}) {
  return (
    <div className={cn('flex w-full items-center justify-center bg-background px-6', FILL)}>
      <div className="max-w-sm text-center">
        <h1 className="display mb-3 text-2xl text-fog-50">Something went wrong</h1>
        <p className="text-[13px] leading-relaxed text-fog-500">{message}</p>
        <Link to={backTo} className="mt-6 inline-block text-[13px] font-medium text-brand-400 hover:text-brand-300">
          {backLabel}
        </Link>
      </div>
    </div>
  )
}

/** Centered panel used while a generation or render job runs. */
export function FocusScreen({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={cn('relative isolate flex w-full items-center justify-center overflow-hidden bg-background px-6', FILL)}>
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="animate-drift absolute left-1/2 top-1/2 size-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.10]"
             style={{ background: 'radial-gradient(circle, hsl(var(--primary)) 0%, transparent 62%)', filter: 'blur(80px)' }} />
      </div>
      <div className="w-full max-w-lg">
        <h1 className="display mb-8 text-center text-[clamp(1.4rem,2.6vw,1.8rem)] leading-tight text-fog-50">{title}</h1>
        {children}
      </div>
    </div>
  )
}
