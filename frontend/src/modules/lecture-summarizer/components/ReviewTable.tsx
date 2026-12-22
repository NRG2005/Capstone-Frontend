import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Scissors, Undo2 } from 'lucide-react'
import { Badge, Input, Select, Spinner } from '@/components/module/primitives'
import { cn } from '@/lib/utils'
import { fmtTime, LABEL_STYLE, summarizerApi, type Lecture } from '../api'

/**
 * The notebook's removal log + manual override: every segment marked for removal, with the option to
 * restore it; and the kept lecture, with the option to cut a segment that should have been removed.
 */
export function ReviewTable({ lecture }: { lecture: Lecture }) {
  const qc = useQueryClient()
  const [tab, setTab] = useState<'removed' | 'kept'>('removed')
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(100)

  const { data: segments, isLoading } = useQuery({
    queryKey: ['summ-segments', lecture.id, lecture.overrides],
    queryFn: () => summarizerApi.segments(lecture.id, 'all'),
  })
  const restore = useMemo(() => new Set(lecture.overrides.restore), [lecture.overrides])
  const remove = useMemo(() => new Set(lecture.overrides.remove), [lecture.overrides])

  const save = useMutation({
    mutationFn: ({ r, x }: { r: Set<number>; x: Set<number> }) => summarizerApi.setOverrides(lecture.id, [...r], [...x]),
    onSuccess: (data) => {
      qc.setQueryData(['summ-ws', lecture.id], data)
      qc.invalidateQueries({ queryKey: ['summ-segments', lecture.id] })
    },
  })

  /** Toggle one segment between cut and kept, keeping the override sets consistent. */
  function toggle(id: number, currentlyCut: boolean) {
    const r = new Set(restore), x = new Set(remove)
    if (currentlyCut) {          // make it kept
      if (x.has(id)) x.delete(id); else r.add(id)
    } else {                     // make it cut
      if (r.has(id)) r.delete(id); else x.add(id)
    }
    save.mutate({ r, x })
  }

  const removed = (segments ?? []).filter((s) => s.label !== 'lecture' || restore.has(s.id))
  const kept = (segments ?? []).filter((s) => s.label === 'lecture' && !restore.has(s.id))
  const labels = Array.from(new Set(removed.map((s) => s.label)))
  const rows = (tab === 'removed'
    ? removed.filter((s) => filter === 'all' || s.label === filter)
    : kept.filter((s) => !search || s.text.toLowerCase().includes(search.toLowerCase())))
  const nOverrides = restore.size + remove.size

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-md border bg-muted p-0.5 text-[13px]">
          {([['removed', `Marked for removal (${removed.filter((s) => s.label !== 'lecture').length})`],
             ['kept', `Kept lecture (${kept.length})`]] as const).map(([k, label]) => (
            <button
              key={k} onClick={() => { setTab(k); setLimit(100) }}
              className={cn('rounded px-3 py-1.5 font-medium transition-colors',
                tab === k ? 'bg-card text-fog-50 shadow-sm' : 'text-fog-500 hover:text-fog-200')}
            >{label}</button>
          ))}
        </div>
        {tab === 'removed' ? (
          <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="h-9 w-48 text-[13px]">
            <option value="all">All categories</option>
            {labels.map((l) => <option key={l} value={l}>{LABEL_STYLE[l]?.name ?? l}</option>)}
          </Select>
        ) : (
          <Input placeholder="Search the kept transcript…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-9 w-64 text-[13px]" />
        )}
        <div className="ml-auto flex items-center gap-3 text-[12px] text-fog-500">
          {save.isPending && <Spinner label="Updating…" />}
          {nOverrides > 0 && <span>{nOverrides} manual change{nOverrides > 1 ? 's' : ''}</span>}
        </div>
      </div>

      {isLoading ? <Spinner label="Loading segments…" /> : rows.length === 0 ? (
        <p className="rounded-md border bg-muted/50 px-4 py-6 text-center text-[13px] text-fog-500">
          {tab === 'removed' ? 'Nothing was marked for removal in this category.' : 'No kept segments match.'}
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-muted text-[11px] uppercase tracking-wider text-fog-500">
              <tr>
                <th className="w-28 px-3 py-2 font-semibold">Time</th>
                <th className="w-32 px-3 py-2 font-semibold">Category</th>
                <th className="px-3 py-2 font-semibold">Transcript</th>
                <th className="w-28 px-3 py-2 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.slice(0, limit).map((s) => {
                const cut = s.label !== 'lecture'
                const manual = restore.has(s.id) || remove.has(s.id)
                const st = LABEL_STYLE[s.label] ?? LABEL_STYLE.lecture
                return (
                  <tr key={s.id} className={cn('align-top', !cut && tab === 'removed' && 'bg-brand-400/5')}>
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-fog-500">{fmtTime(s.start)} – {fmtTime(s.end)}</td>
                    <td className="px-3 py-2">
                      {tab === 'removed' && !cut ? <Badge tone="teal">Restored</Badge> : <Badge tone={st.tone}>{st.name}</Badge>}
                      {manual && cut && <span className="ml-1 text-[10px] text-fog-600">manual</span>}
                    </td>
                    <td className="px-3 py-2 leading-snug text-fog-300">{s.text || <em className="text-fog-600">(no speech)</em>}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => toggle(s.id, cut)}
                        className={cn('inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors',
                          cut ? 'text-brand-400 hover:bg-brand-400/10' : 'text-danger hover:bg-danger/10')}
                      >
                        {cut ? <><Undo2 className="size-3" />Restore</> : <><Scissors className="size-3" />Cut</>}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {rows.length > limit && (
            <button onClick={() => setLimit(limit + 200)} className="w-full border-t bg-muted/50 py-2.5 text-[12px] font-medium text-brand-400 hover:bg-muted">
              Show more ({rows.length - limit} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  )
}
