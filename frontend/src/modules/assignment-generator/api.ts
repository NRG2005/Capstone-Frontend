// Typed API client. SSE frames follow the backend protocol in routers/assignments.py.

import { API, apiUrl } from '@/config/api';

const BASE = apiUrl(API.assignments);

export type Difficulty = 'banana' | 'orange' | 'jackfruit';

export interface GeneratePayload {
  prompt: string;
  difficulty: Difficulty;
  llm_allowed: boolean;
  web_search: 'always' | 'auto';
  doc_ids: number[];
}

export interface IdeaCard {
  title: string;
  concept: string;
  difficulty_fit: string;
  llm_resistance: string;
  suggested_prompt: string;
}

export interface VersionOut {
  id: number;
  version_no: number;
  assignment_md: string;
  solution_md: string;
  has_notebook: boolean;
  created_at: string;
}

export interface AssignmentOut {
  id: number;
  title: string;
  prompt: string;
  difficulty: Difficulty;
  llm_allowed: boolean;
  created_at: string;
}

export interface AssignmentDetail extends AssignmentOut {
  versions: VersionOut[];
  messages: { id: number; role: string; content: string; created_at: string }[];
}

export type SSEFrame =
  | { type: 'stage'; stage: string }
  | { type: 'token'; data: string }
  | {
      type: 'done'; assignment_id: number; version_no: number;
      solution_md: string; has_notebook: boolean; used_web_search: boolean;
    }
  | { type: 'error'; data: string };

/** POST an SSE endpoint and invoke onFrame per event.
 *  Pass an AbortSignal to let the caller cancel the run. */
export async function streamSSE(
  path: string,
  body: unknown,
  onFrame: (f: SSEFrame) => void,
  signal?: AbortSignal,
): Promise<void> {
  let resp: Response;
  try {
    resp = await fetch(`${BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (signal?.aborted) return; // user cancelled before headers arrived
    onFrame({ type: 'error', data: `Request failed: ${e}` });
    return;
  }
  if (!resp.ok || !resp.body) {
    onFrame({ type: 'error', data: `Request failed (${resp.status})` });
    return;
  }
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const parts = buf.split('\n\n');
      buf = parts.pop() ?? '';
      for (const part of parts) {
        const line = part.trim();
        if (line.startsWith('data: ')) {
          try {
            onFrame(JSON.parse(line.slice(6)) as SSEFrame);
          } catch { /* skip malformed frame */ }
        }
      }
    }
  } catch (e) {
    if (signal?.aborted) return; // user cancelled mid-stream — not an error
    onFrame({ type: 'error', data: `Connection lost: ${e}` });
  }
}

export async function uploadDoc(file: File): Promise<{ id: number; filename: string; n_pages: number }> {
  const fd = new FormData();
  fd.append('file', file);
  const resp = await fetch(`${BASE}/uploads`, { method: 'POST', body: fd });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ detail: `Upload failed (${resp.status})` }));
    throw new Error(err.detail);
  }
  return resp.json();
}

export async function fetchIdeas(payload: {
  prompt: string; difficulty: Difficulty | null; web_search: 'always' | 'auto'; doc_ids: number[];
}): Promise<{ ideas: IdeaCard[]; used_web_search: boolean }> {
  const resp = await fetch(`${BASE}/ideas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => null);
    throw new Error(err?.detail ?? `Ideas request failed (${resp.status})`);
  }
  return resp.json();
}

export async function listAssignments(): Promise<AssignmentOut[]> {
  const resp = await fetch(`${BASE}/assignments`);
  return resp.json();
}

export async function getAssignment(id: number): Promise<AssignmentDetail> {
  const resp = await fetch(`${BASE}/assignments/${id}`);
  if (!resp.ok) throw new Error('Not found');
  return resp.json();
}

export async function getMeta(): Promise<{ formats: string[]; web_search_available: boolean }> {
  const resp = await fetch(`${BASE}/assignments/meta/export-formats`);
  return resp.json();
}

export function exportUrl(id: number, fmt: string, which: 'assignment' | 'solution', version?: number): string {
  const v = version ? `&version=${version}` : '';
  return `${BASE}/assignments/${id}/export?fmt=${fmt}&which=${which}${v}`;
}
