# Lecture Platform

One product for teachers: a single portal (PES University Learning Portal theme) that brings five modules together,
backed by one API, one Python environment and one `.env` file.

| Tab in the portal | Module | What it does |
|---|---|---|
| **AV Summary Generator** | `backend/av_summary` | Turns notes / a transcript / a slide deck / just a topic into a narrated lecture video. Three pipelines (Full AI, Slides + Voiceover, Topic Video), per-slide review and regeneration, image search with vision checks, Manim animations. **Narration is spoken in the teacher's cloned voice.** |
| **Lecture Summarizer** | `backend/summarizer` | GPU pipeline from the Colab notebook: Whisper → pause splitting → rules + ModernBERT + GLiNER classification → FFmpeg cut. Removal log with manual restore/cut, cleaned video/audio, remapped transcripts, compression, 7–15 min topic segmentation (Ollama), publish the transcript to a course knowledge base. |
| **Assignment Generator** | `backend/assignments` | Banana / Orange / Jackfruit assignments, bias-checked and LLM-resistant, sample solutions, chat refinement with versions, idea brainstormer, library, MD / PDF / DOCX / Jupyter export. |
| **Chatbot + voice agent** (floating assistant, all pages) | `backend/chatbot` | LangGraph Q&A over the course knowledge base (Supabase + pgvector), quiz-aware, web search (`/ws`), hands-free voice conversation. **It answers in the teacher's voice.** |
| *(used by the two above)* **Voice replication** | `backend/voice` | Fine-tuned F5-TTS model of the lecturer's voice, plus speech-to-text and voice-activity detection. |

```
frontend/            React portal (Vite, Tailwind, shadcn) — src/modules/ holds the three tool UIs
backend/
  main.py            the single FastAPI app (all routes, /ws/voice, serves the built portal)
  voice/             teacher voice (vendored F5-TTS inference code), STT, VAD, TTS fallback
  chatbot/           LangGraph chatbot, REST + WebSocket voice agent, bundled course data
  rag/               course knowledge base (Supabase) — query, upload, file serving
  av_summary/        AV summary generator
  summarizer/        lecture cleaner + topic segmentation
  assignments/       assignment generator
  mcq/               quiz response storage
models/teacher_voice/  the teacher's model files (not in git)
data/                  runtime data: databases, uploads, generated videos (not in git)
docs/                  project report, slides, methodology
```

## Run it

```bash
./start.sh           # first run creates .venv, installs everything, then starts API :8000 + portal :5173
./start.sh prod      # builds the portal and serves everything from http://localhost:8000
./start.sh api       # API only (docs at http://localhost:8000/docs)
```

Open **http://localhost:5173**. All configuration lives in the one `.env` (template: `.env.example`).

**System tools:** `ffmpeg`, `poppler` (PDF → images), LibreOffice (`soffice`, PPTX → images), `pango`+`cairo` (PDF export, Manim).
Optional: LaTeX (Manim formulas), [Ollama](https://ollama.com) with `ollama pull llama3.1:8b` (lecture topics).
macOS: `brew install ffmpeg poppler pango cairo pkg-config python@3.11 node` and `brew install --cask libreoffice`.

## Keys (`.env`)

| Variable | Used by |
|---|---|
| `GROQ_API_KEY` | chatbot (Qwen via Groq), assignment generator (both also rotate over the numbered keys when rate limited) |
| `GOOGLE_API_KEY` | chatbot failover (Gemini) |
| `TAVILY_API_KEY` | chatbot `/ws` web search, assignment web search |
| `SUPABASE_URL`, `SUPABASE_KEY` | course knowledge base |
| `GROQ_API_KEY_1` … `_6`, `GROQ_MODEL`, `GROQ_RPM/TPM/…` | AV summary — the rotator spreads calls over every numbered key (for AV, the bare `GROQ_API_KEY` is used only if no numbered key is set) |
| `GOOGLE_CSE_API_KEY`, `GOOGLE_CSE_CX` | AV summary slide-image search |
| `VOICE_TTS_BACKEND` | `teacher` (default) or `edge` |

## The teacher's voice

The model files are the real result of the Voice Replication module and are **not in git** (a real person's voice). Put
`teacher_f5.safetensors`, `vocab.txt`, `voice_prompt.wav`, `voice_prompt.txt` in `models/teacher_voice/` (or set
`TEACHER_VOICE_DIR`). Both the chatbot voice agent and the AV summary narration use it. If the files are missing the product
keeps working with an Edge neural voice and the sidebar badge says so (`GET /api/voice/status`).
Speed: about 2× real time on an Apple GPU; use a CUDA GPU in deployment. `TEACHER_VOICE_NFE_STEPS=16` halves the time for
live conversation. Non-commercial use only (CC-BY-NC base weights); only share the model with the teacher's consent.

## GPU deployment

Run the same app on a machine with an NVIDIA GPU: install the CUDA build of PyTorch first (see `requirements.txt`), then
`./start.sh prod`. Whisper, ModernBERT, GLiNER, NVENC encoding, the voice-agent STT and the teacher voice all pick CUDA up
automatically. The Lecture Summarizer sidebar shows whether a GPU is in use.

## Notes

- Ports: one API on **8000**, portal dev server on **5173**. The old services on 5001/5002/5003 no longer exist.
- Quiz results (`/api/save-mcq-responses`) are stored in `backend/chatbot/data/responsible_ai_mcq.json` and read by the chatbot.
- Course documents uploaded in the portal are indexed into Supabase and copied to `data/uploads/` for the in-portal viewers.
