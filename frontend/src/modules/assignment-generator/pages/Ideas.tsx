import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchIdeas, type Difficulty, type IdeaCard } from '../api';
import { DifficultyPicker, DocUpload, type UploadedFile } from '../components/shared';

export default function Ideas() {
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState('');
  const [anyDiff, setAnyDiff] = useState(true);
  const [difficulty, setDifficulty] = useState<Difficulty>('orange');
  const [alwaysWeb, setAlwaysWeb] = useState(false);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [ideas, setIdeas] = useState<IdeaCard[]>([]);
  const [usedWeb, setUsedWeb] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const brainstorm = async () => {
    setBusy(true);
    setError('');
    setIdeas([]);
    try {
      const res = await fetchIdeas({
        prompt,
        difficulty: anyDiff ? null : difficulty,
        web_search: alwaysWeb ? 'always' : 'auto',
        doc_ids: files.map((f) => f.id),
      });
      setIdeas(res.ideas);
      setUsedWeb(res.used_web_search);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h2>Assignment Ideas</h2>
      <p className="info-note" style={{ fontSize: 13 }}>
        Not sure what to assign? Describe your course and goals — get concrete,
        LLM-resistant ideas with ready-to-use prompts for the Generate page.
      </p>

      <div className="panel">
        <div className="panel-header">What are you teaching?</div>
        <textarea
          rows={3}
          placeholder="e.g. I teach Database Technologies to 3rd-year CSE students. We just covered indexing and query optimization…"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <label className="checkline">
          <input type="checkbox" checked={anyDiff} onChange={(e) => setAnyDiff(e.target.checked)} />
          Suggest across all difficulty levels
        </label>
        {!anyDiff && <DifficultyPicker value={difficulty} onChange={setDifficulty} />}
        <label className="checkline">
          <input type="checkbox" checked={alwaysWeb} onChange={(e) => setAlwaysWeb(e.target.checked)} />
          Always use web search
        </label>
        <DocUpload files={files} setFiles={setFiles} onError={setError} />
        <div style={{ marginTop: 14 }}>
          <button className="btn-primary" disabled={busy || prompt.trim().length < 5} onClick={brainstorm}>
            {busy ? 'Brainstorming…' : 'Suggest Ideas'}
          </button>
        </div>
      </div>

      {error && <div className="error-banner">⚠ {error}</div>}
      {usedWeb && <div className="info-note">Web search was used to inform these ideas.</div>}

      <div className="idea-grid">
        {ideas.map((idea, i) => (
          <div key={i} className="idea-card">
            <h3>{idea.title}</h3>
            <div className="meta">🎯 {idea.difficulty_fit}</div>
            <p>{idea.concept}</p>
            <p className="meta">🛡 {idea.llm_resistance}</p>
            <div className="grow" />
            <button
              className="btn-secondary"
              onClick={() => navigate('/assignment-generator', { state: { prompt: idea.suggested_prompt } })}
            >
              Use this prompt →
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
