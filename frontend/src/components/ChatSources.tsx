import { Check } from 'lucide-react';

export type SourceKey = 'tr' | 'tb' | 'ws';
export type SourceSwitches = Record<SourceKey, boolean>;

export interface SourceUsed {
  key: SourceKey;
  label: string;
  passages?: { text: string; relevance: number }[];
  links?: { title: string; url: string }[];
  error?: string | null;
}

export const NO_SOURCES: SourceSwitches = { tr: false, tb: false, ws: false };

const OPTIONS: { key: SourceKey; label: string }[] = [
  { key: 'tr', label: 'Transcript' },
  { key: 'tb', label: 'Textbook' },
  { key: 'ws', label: 'Web search' },
];

export function SourceToggles({ value, onChange }: { value: SourceSwitches; onChange: (next: SourceSwitches) => void }) {
  const anyOn = OPTIONS.some(o => value[o.key]);
  return (
    <div className="mb-3">
      <div className="mb-1.5 text-xs text-muted-foreground">
        {anyOn ? 'Answering only from the sources switched on' : "All off: answering from the model's own knowledge"}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {OPTIONS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={value[key]}
            title={`/${key}`}
            onClick={() => onChange({ ...value, [key]: !value[key] })}
            className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
              value[key]
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-white text-muted-foreground hover:bg-muted'
            }`}
          >
            {value[key] && <Check size={12} />}
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** What a reply was built from, with the retrieved passages and web links one click away. */
export function SourcesNote({ used }: { used: SourceUsed[] }) {
  if (used.length === 0) {
    return <div className="mt-2 border-t border-border pt-2 text-xs">Source: model's own knowledge</div>;
  }
  const summary = used
    .map(s => {
      if (s.error) return `${s.label} (unavailable)`;
      const n = s.links?.length ?? s.passages?.length ?? 0;
      return `${s.label} (${n} ${s.links ? 'result' : 'passage'}${n === 1 ? '' : 's'})`;
    })
    .join(' · ');
  return (
    <details className="mt-2 border-t border-border pt-2 text-xs">
      <summary className="cursor-pointer font-medium">Sources: {summary}</summary>
      {used.map(s => (
        <div key={s.key} className="mt-2">
          <div className="font-semibold">{s.label}</div>
          {s.error && <div>{s.error}</div>}
          {s.passages?.map((p, i) => (
            <div key={i} className="mt-1 border-l-2 border-primary/30 pl-2">
              {p.relevance}% match: {p.text}…
            </div>
          ))}
          {s.links?.map(l => (
            <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="mt-1 block truncate underline">
              {l.title || l.url}
            </a>
          ))}
        </div>
      ))}
    </details>
  );
}
