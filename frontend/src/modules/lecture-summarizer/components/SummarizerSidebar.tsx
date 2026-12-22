import * as React from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Cpu, Plus, Scissors, Server, SlidersHorizontal, Trash2 } from 'lucide-react'
import { ModuleSidebar, SidebarGroup } from '@/components/module/ModuleShell'
import { cn } from '@/lib/utils'
import { fmtMinutes, summarizerApi } from '../api'
import { isDemo } from '../studio/demo'

function RuntimeWidget() {
  const { data } = useQuery({ queryKey: ['summ-status'], queryFn: summarizerApi.status, refetchInterval: 15000, retry: false })
  if (!data) return <p className="px-1 text-[11px] text-fog-600">Runtime status unavailable</p>
  const { runtime, ollama } = data
  const gpu = runtime.cuda
  return (
    <div className="flex flex-col gap-2 px-1">
      <div className="flex items-center gap-2">
        <Cpu className={cn('size-3 shrink-0', gpu ? 'text-ok' : 'text-warn')} />
        <span className="flex-1 text-[11px] font-medium text-fog-400">
          {gpu ? `GPU: ${runtime.device_name}` : 'No CUDA GPU — running on CPU'}
        </span>
      </div>
      {!gpu && (
        <p className="text-[10px] leading-snug text-fog-600">
          Whisper, ModernBERT and GLiNER are built for a GPU (a T4 handles a 1-hour lecture in minutes). On CPU use the tiny/base model.
        </p>
      )}
      <div className="flex items-center gap-2">
        <Server className={cn('size-3 shrink-0', ollama.reachable ? 'text-ok' : 'text-fog-600')} />
        <span className="flex-1 text-[11px] font-medium text-fog-400">
          {ollama.reachable ? (ollama.model_available ? `Ollama · ${ollama.model}` : `Ollama · pull ${ollama.model}`) : 'Ollama offline (topics only)'}
        </span>
      </div>
    </div>
  )
}

function History() {
  const { wid } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['summ-list'], queryFn: summarizerApi.list, refetchInterval: 8000, retry: false })
  const del = useMutation({
    mutationFn: (id: string) => summarizerApi.remove(id),
    onSuccess: (_d, id) => { qc.invalidateQueries({ queryKey: ['summ-list'] }); if (id === wid) navigate('/lecture-summarizer') },
  })
  const lectures = data?.filter((l) => !isDemo(l.id))   // the demo lecture only opens by uploading its file
  if (!lectures?.length) return <p className="text-[12px] text-fog-600">No lectures yet.</p>
  return (
    <ul className="flex flex-col gap-1">
      {lectures.map((l) => (
        <li key={l.id} className="group flex items-center gap-1">
          <Link
            to={`/lecture-summarizer/${l.id}`}
            className={cn('min-w-0 flex-1 rounded-md px-2.5 py-2 text-[12px] transition-colors',
              l.id === wid ? 'bg-primary/10 text-fog-50' : 'text-fog-400 hover:bg-muted')}
          >
            <span className="block truncate font-medium">{l.name}</span>
            <span className="block text-[10px] text-fog-600">
              {l.video_info ? fmtMinutes(l.video_info.duration_sec) : '—'} · {l.rendered ? 'cleaned' : l.analyzed ? 'to review' : 'analysing'}
            </span>
          </Link>
          <button
            onClick={() => { if (confirm(`Delete "${l.name}" and all its files?`)) del.mutate(l.id) }}
            className="shrink-0 p-1.5 text-fog-600 opacity-0 transition-opacity hover:text-danger group-hover:opacity-100" title="Delete"
          ><Trash2 className="size-3.5" /></button>
        </li>
      ))}
    </ul>
  )
}

export function SummarizerSidebar({ children }: { children?: React.ReactNode }) {
  return (
    <ModuleSidebar
      title="Lecture Summarizer"
      subtitle="Clean · transcribe · segment"
      icon={<Scissors className="size-[18px]" />}
      footer={<RuntimeWidget />}
    >
      {children}
      <SidebarGroup title="Lectures">
        <Link to="/lecture-summarizer" className="flex items-center gap-2 rounded-md border border-dashed px-2.5 py-2 text-[12px] font-medium text-fog-400 transition-colors hover:border-brand-400/50 hover:text-brand-400">
          <Plus className="size-3.5" />New lecture
        </Link>
        <Link to="/lecture-summarizer/advanced" className="flex items-center gap-2 px-2.5 py-1 text-[12px] text-fog-600 transition-colors hover:text-brand-400">
          <SlidersHorizontal className="size-3.5" />Advanced settings
        </Link>
        <History />
      </SidebarGroup>
    </ModuleSidebar>
  )
}
