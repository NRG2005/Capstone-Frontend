import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listAssignments, type AssignmentOut } from '../api';

export default function Library() {
  const navigate = useNavigate();
  const [items, setItems] = useState<AssignmentOut[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    listAssignments().then(setItems).catch(() => setError('Could not reach the backend.'));
  }, []);

  return (
    <div>
      <h2>Assignment Library</h2>
      {error && <div className="error-banner">⚠ {error}</div>}
      {!items.length && !error && (
        <p className="info-note">No assignments yet — generate your first one!</p>
      )}
      {items.length > 0 && (
        <table className="lib-table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Difficulty</th>
              <th>AI policy</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id} style={{ cursor: 'pointer' }}
                  onClick={() => navigate('/assignment-generator', { state: { openId: a.id } })}>
                <td>{a.title.replace(/^"|"$/g, '')}</td>
                <td><span className={`badge ${a.difficulty}`}>{a.difficulty}</span></td>
                <td>{a.llm_allowed ? 'LLMs allowed' : 'No LLMs'}</td>
                <td>{new Date(a.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
