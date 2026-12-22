"""App configuration via environment variables (.env supported).

Swapping to locally hosted models later is a config change only:
set LLM_BASE_URL to e.g. http://localhost:11434/v1 (Ollama) or a vLLM
endpoint, and LLM_MODEL / LLM_SMALL_MODEL to the local model names.
"""
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

from ..settings import ASSIGNMENTS_DIR, ROOT_DIR

DATA_DIR = ASSIGNMENTS_DIR
UPLOAD_DIR = DATA_DIR / "uploads"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT_DIR / ".env", extra="ignore")

    # LLM provider (OpenAI-compatible). Groq now, local later.
    groq_api_key: str = ""
    llm_base_url: str = "https://api.groq.com/openai/v1"
    llm_model: str = "qwen/qwen3.8-27b"          # spec + draft model
    llm_small_model: str = "openai/gpt-oss-20b"  # cheap stages: digest, queries
    # Stage spreading: Groq free-tier TPM limits are per-model buckets, so
    # running critique/solution on different models triples effective TPM.
    # For local hosting, point all three at the same local model.
    llm_critique_model: str = "openai/gpt-oss-120b"
    llm_solution_model: str = "qwen/qwen3.8-27b"
    llm_max_tokens: int = 4000                 # per-request output budget (fits free-tier TPM)
    llm_temperature: float = 0.6

    # Reasoning models on Groq stream <think> tokens unless hidden.
    reasoning_format: str = "hidden"

    # Rate limiting / retries
    llm_max_retries: int = 4
    llm_retry_base_delay: float = 2.0
    digest_max_concurrency: int = 2  # throttle map-reduce fan-out (free-tier RPM)

    # Web search (optional feature; empty key disables it)
    tavily_api_key: str = ""

    # Upload caps
    max_upload_mb: int = 25
    max_upload_files: int = 5
    max_doc_pages: int = 300

    # Retrieval
    chunk_tokens: int = 800
    chunk_overlap_tokens: int = 120
    retrieval_top_k: int = 8
    # Groq free-tier TPM caps a single request at 8000 tokens (input +
    # max_tokens), so reference material (digest/excerpts/web) is trimmed to
    # this budget before prompting — otherwise doc-grounded runs 413 forever.
    reference_budget_tokens: int = 2000
    embedding_model: str = "BAAI/bge-small-en-v1.5"

    # Refinement history bounds
    history_verbatim_turns: int = 3

    db_path: Path = DATA_DIR / "app.db"


settings = Settings()
DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
