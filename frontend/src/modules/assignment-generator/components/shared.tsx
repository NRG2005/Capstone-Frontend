import { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { uploadDoc, type Difficulty } from '../api';
import { plainMath } from '../math';

export const DIFFS: { key: Difficulty; emoji: string; name: string; desc: string }[] = [
  { key: 'banana', emoji: '🍌', name: 'Banana', desc: '~2 marks · 1–2 hours · focused' },
  { key: 'orange', emoji: '🍊', name: 'Orange', desc: 'Test-like · 5–6 hours · multi-part' },
  { key: 'jackfruit', emoji: '🥭', name: 'Jackfruit', desc: 'Multi-week final project · milestones + viva' },
];

export function DifficultyPicker({ value, onChange }: {
  value: Difficulty; onChange: (d: Difficulty) => void;
}) {
  return (
    <div className="difficulty-row">
      {DIFFS.map((d) => (
        <div
          key={d.key}
          className={`diff-card ${value === d.key ? 'selected' : ''}`}
          onClick={() => onChange(d.key)}
        >
          <div className="emoji">{d.emoji}</div>
          <div className="name">{d.name}</div>
          <div className="desc">{d.desc}</div>
        </div>
      ))}
    </div>
  );
}

export interface UploadedFile { id: number; filename: string; n_pages: number }

export function DocUpload({ files, setFiles, onError }: {
  files: UploadedFile[];
  setFiles: (f: UploadedFile[]) => void;
  onError: (msg: string) => void;
}) {
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handle = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    try {
      const added: UploadedFile[] = [];
      for (const file of Array.from(list)) {
        added.push(await uploadDoc(file));
      }
      setFiles([...files, ...added]);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div
        className={`dropzone ${drag ? 'drag' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? 'Uploading & indexing… (large docs take a moment)'
          : 'Drop supporting documents here or click to browse (PDF, PPTX, DOCX, TXT, MD)'}
        <input
          ref={inputRef} type="file" hidden multiple
          accept=".pdf,.pptx,.docx,.txt,.md"
          onChange={(e) => handle(e.target.files)}
        />
      </div>
      <div>
        {files.map((f) => (
          <span key={f.id} className="file-chip">
            📄 {f.filename} ({f.n_pages}p)
            <button onClick={() => setFiles(files.filter((x) => x.id !== f.id))}>✕</button>
          </span>
        ))}
      </div>
    </div>
  );
}

export const STAGES: Record<string, string> = {
  planning: 'Planning',
  searching: 'Searching web',
  drafting: 'Drafting',
  reviewing: 'Reviewing & writing',
  solving: 'Sample solution',
  notebook: 'Building notebook',
};

export function ProgressSteps({ current, seen }: { current: string; seen: string[] }) {
  const keys = Object.keys(STAGES).filter((k) => seen.includes(k) || k === current);
  if (!keys.length) return null;
  return (
    <div className="progress-steps">
      {keys.map((k) => (
        <span key={k} className={`step ${k === current ? 'active' : 'done'}`}>
          {STAGES[k]}{k === current ? '…' : ' ✓'}
        </span>
      ))}
    </div>
  );
}

const FRONT_MATTER = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*\n/;
const FIELD_LABELS: Record<string, string> = {
  course: 'Course', difficulty: 'Difficulty', marks: 'Marks', estimated_time: 'Time', ai_policy: 'AI use',
};

/** Model output sometimes arrives wrapped in a ```markdown fence, which would show the whole page as code. */
function forDisplay(text: string): string {
  let md = text.trimStart();
  const opening = /^```(markdown|md)[ \t]*\n/i;
  if (opening.test(md)) {
    md = md.replace(opening, '').trimEnd();
    const fences = md.match(/^[ \t]*```/gm)?.length ?? 0;
    if (fences % 2 === 1) md = md.replace(/\n```$/, '');
  }
  // The metadata header becomes one readable line (the title is repeated as the first heading).
  return md.replace(FRONT_MATTER, (_, body: string) => {
    const fields = body.split('\n').flatMap((line) => {
      const [key, ...rest] = line.split(':');
      const value = rest.join(':').trim().replace(/^"|"$/g, '');
      return FIELD_LABELS[key] && value ? [`**${FIELD_LABELS[key]}:** ${value}`] : [];
    });
    return `${fields.join(' · ')}\n\n`;
  });
}

export function Markdown({ text }: { text: string }) {
  return (
    <div className="preview">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{plainMath(forDisplay(text))}</ReactMarkdown>
    </div>
  );
}
