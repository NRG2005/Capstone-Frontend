import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  exportUrl, getAssignment, getMeta, streamSSE,
  type Difficulty, type SSEFrame, type VersionOut,
} from '../api';
import {
  DifficultyPicker, DocUpload, Markdown, ProgressSteps, type UploadedFile,
} from '../components/shared';

interface RunState {
  running: boolean;
  stage: string;
  seenStages: string[];
  streamText: string;
}

const IDLE: RunState = { running: false, stage: '', seenStages: [], streamText: '' };

export default function Generate() {
  const location = useLocation();
  const prefill = (location.state as { prompt?: string } | null)?.prompt ?? '';
  const openId = (location.state as { openId?: number } | null)?.openId;

  const [prompt, setPrompt] = useState(prefill);
  const [difficulty, setDifficulty] = useState<Difficulty>('orange');
  const [llmAllowed, setLlmAllowed] = useState(true);
  const [alwaysWeb, setAlwaysWeb] = useState(false);
  const [webAvailable, setWebAvailable] = useState(false);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [formats, setFormats] = useState<string[]>(['md', 'docx']);

  const [run, setRun] = useState<RunState>(IDLE);
  const [error, setError] = useState('');
  const [assignmentId, setAssignmentId] = useState<number | null>(null);
  const [versions, setVersions] = useState<VersionOut[]>([]);
  const [activeVersion, setActiveVersion] = useState(0); // index into versions
  const [tab, setTab] = useState<'assignment' | 'solution'>('assignment');
  const [chat, setChat] = useState<{ role: string; content: string }[]>([]);
  const [refineMsg, setRefineMsg] = useState('');
  const previewRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    getMeta().then((m) => {
      setFormats(m.formats);
      setWebAvailable(m.web_search_available);
    }).catch(() => undefined);
  }, []);

  // Reopen from Library
  useEffect(() => {
    if (!openId) return;
    getAssignment(openId).then((a) => {
      setAssignmentId(a.id);
      setPrompt(a.prompt);
      setDifficulty(a.difficulty);
      setLlmAllowed(a.llm_allowed);
      setVersions(a.versions);
      setActiveVersion(a.versions.length - 1);
      setChat(a.messages.map((m) => ({ role: m.role, content: m.content })));
    }).catch(() => setError('Could not load assignment.'));
  }, [openId]);

  const onFrame = (frame: SSEFrame) => {
    if (frame.type === 'stage') {
      setRun((r) => ({
        ...r,
        stage: frame.stage,
        seenStages: r.stage && !r.seenStages.includes(r.stage)
          ? [...r.seenStages, r.stage] : r.seenStages,
        // token stream restarts at each reviewing stage
        streamText: frame.stage === 'reviewing' ? '' : r.streamText,
      }));
    } else if (frame.type === 'token') {
      setRun((r) => ({ ...r, streamText: r.streamText + frame.data }));
      previewRef.current?.scrollTo({ top: previewRef.current.scrollHeight });
    } else if (frame.type === 'error') {
      setError(frame.data);
      setRun(IDLE);
    } else if (frame.type === 'done') {
      setAssignmentId(frame.assignment_id);
      getAssignment(frame.assignment_id).then((a) => {
        setVersions(a.versions);
        setActiveVersion(a.versions.length - 1);
      });
      if (frame.used_web_search) {
        setChat((c) => [...c, { role: 'system', content: 'Web search was used for this version.' }]);
      }
      setRun(IDLE);
      setTab('assignment');
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRun(IDLE);
    setError('Cancelled.');
  };

  const generate = async () => {
    setError('');
    setVersions([]);
    setAssignmentId(null);
    setChat([]);
    setRun({ ...IDLE, running: true });
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    await streamSSE('/assignments/generate', {
      prompt,
      difficulty,
      llm_allowed: llmAllowed,
      web_search: alwaysWeb ? 'always' : 'auto',
      doc_ids: files.map((f) => f.id),
    }, onFrame, ctrl.signal);
    if (abortRef.current === ctrl) abortRef.current = null;
    setRun((r) => ({ ...r, running: false }));
  };

  const refine = async () => {
    if (!assignmentId || !refineMsg.trim()) return;
    setError('');
    setChat((c) => [...c, { role: 'teacher', content: refineMsg }]);
    const msg = refineMsg;
    setRefineMsg('');
    setRun({ ...IDLE, running: true });
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    await streamSSE(`/assignments/${assignmentId}/refine`, { message: msg }, onFrame, ctrl.signal);
    if (abortRef.current === ctrl) abortRef.current = null;
    setRun((r) => ({ ...r, running: false }));
  };

  const current = versions[activeVersion];
  const displayMd = run.running && run.streamText
    ? run.streamText
    : (tab === 'assignment' ? current?.assignment_md : current?.solution_md) ?? '';

  return (
    <div>
      <h2>Generate Assignment</h2>

      <div className="panel">
        <div className="panel-header">Assignment brief</div>
        <textarea
          rows={4}
          placeholder="e.g. Generate an assignment for my 3rd-year engineering students on Docker networking, based on the attached slides. I want it to test their understanding of bridge networks and container DNS…"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <DifficultyPicker value={difficulty} onChange={setDifficulty} />
        <label className="checkline">
          <input type="checkbox" checked={llmAllowed} onChange={(e) => setLlmAllowed(e.target.checked)} />
          Students may use LLMs/AI tools (assignment is designed to stay meaningful either way)
        </label>
        {webAvailable && (
          <label className="checkline">
            <input type="checkbox" checked={alwaysWeb} onChange={(e) => setAlwaysWeb(e.target.checked)} />
            Always use web search (unchecked: decided automatically from your prompt)
          </label>
        )}
        <DocUpload files={files} setFiles={setFiles} onError={setError} />
        <div style={{ marginTop: 14, display: 'flex', gap: 8, alignItems: 'center' }}>
          <button className="btn-primary" disabled={run.running || prompt.trim().length < 5} onClick={generate}>
            {run.running ? 'Generating…' : 'Generate Assignment'}
          </button>
          {run.running && (
            <button className="btn-ghost" onClick={cancel}>Cancel</button>
          )}
          {!run.running && prompt.trim().length < 5 && (
            <span style={{ fontSize: 13, opacity: 0.7 }}>
              Type a short brief in the box above to enable this button.
            </span>
          )}
        </div>
      </div>

      {error && <div className="error-banner">⚠ {error}</div>}
      {run.running && <ProgressSteps current={run.stage} seen={run.seenStages} />}

      {(current || (run.running && run.streamText)) && (
        <div className="split">
          <div className="left">
            <div className="tabs">
              <button className={tab === 'assignment' ? 'active' : ''} onClick={() => setTab('assignment')}>
                Assignment
              </button>
              <button className={tab === 'solution' ? 'active' : ''} onClick={() => setTab('solution')}>
                Sample Solution
              </button>
            </div>
            {versions.length > 0 && !run.running && (
              <div className="version-bar">
                <span>Version:</span>
                <select
                  value={activeVersion}
                  onChange={(e) => setActiveVersion(Number(e.target.value))}
                >
                  {versions.map((v, i) => (
                    <option key={v.id} value={i}>v{v.version_no}</option>
                  ))}
                </select>
                {formats.map((f) => (
                  (f !== 'ipynb' || current?.has_notebook) && assignmentId && (
                    <a key={f} className="btn-ghost" style={{ display: 'inline-block' }}
                       href={exportUrl(assignmentId, f, tab, current?.version_no)}>
                      ⬇ {f.toUpperCase()}
                    </a>
                  )
                ))}
              </div>
            )}
            <div ref={previewRef} style={{ maxHeight: '70vh', overflowY: 'auto' }}>
              <Markdown text={displayMd} />
            </div>
          </div>

          <div className="right">
            <div className="panel">
              <div className="panel-header">Refine this assignment</div>
              <div className="chat-box">
                {chat.map((m, i) => (
                  <div key={i} className={`chat-msg ${m.role}`}>{m.content}</div>
                ))}
              </div>
              <textarea
                rows={3}
                placeholder="e.g. Make task 2 harder, add a dataset component, reduce the total marks to 10…"
                value={refineMsg}
                onChange={(e) => setRefineMsg(e.target.value)}
                disabled={!assignmentId || run.running}
              />
              <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
                <button className="btn-secondary" onClick={refine}
                        disabled={!assignmentId || run.running || !refineMsg.trim()}>
                  {run.running ? 'Working…' : 'Request changes'}
                </button>
                {run.running && (
                  <button className="btn-ghost" onClick={cancel}>Cancel</button>
                )}
              </div>
              <div className="info-note">
                Each refinement creates a new version — earlier versions stay in the selector.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
