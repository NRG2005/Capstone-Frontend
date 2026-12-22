// One backend for every module (FastAPI, see backend/main.py).
//   dev:        the Vite dev server proxies /api, /ws and /uploads to http://localhost:8000
//   production: FastAPI serves this app and the API from the same origin
// Set VITE_API_BASE only if the API lives on a different origin.
export const API_BASE: string = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';

export const apiUrl = (path: string): string => `${API_BASE}${path}`;

export const wsUrl = (path: string): string => {
  if (API_BASE) return API_BASE.replace(/^http/, 'ws') + path;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${path}`;
};

export const API = {
  chat: '/api',                          // /api/chat, /api/health, /api/score, /api/voice/*
  voiceWs: '/ws/voice',
  rag: '/api',                           // /api/upload, /api/rag/query
  mcq: '/api',                           // /api/save-mcq-responses
  av: '/api/av',                         // AV summary generator
  assignments: '/api/assignment-generator',
  summarizer: '/api/summarizer',
} as const;
