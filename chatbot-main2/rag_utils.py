"""
RAG utilities for transcript and textbook processing with semantic chunking.
Persistent FAISS stores so embeddings aren't recomputed on every run.
Enhanced with quality metrics for retrieval assessment.
"""

import os
from typing import List, Dict, Tuple
try:
    from langchain_experimental.text_splitter import SemanticChunker
except ImportError:
    # Fallback if SemanticChunker is not available
    from langchain.text_splitter import RecursiveCharacterTextSplitter as SemanticChunker
from langchain_community.vectorstores import FAISS
from langchain_core.documents import Document
from sentence_transformers import SentenceTransformer
from datetime import datetime
import numpy as np

EMBEDDINGS_MODEL = "all-MiniLM-L6-v2"
FAISS_DIR = "faiss_stores"
LOG_DIR = "logs"
SIMILARITY_LOG_PATH = os.path.join(LOG_DIR, "similarity_scores.log")

os.makedirs(FAISS_DIR, exist_ok=True)
os.makedirs(LOG_DIR, exist_ok=True)


class SentenceTransformerWrapper:
    """Wrap SentenceTransformer to provide embed_documents / embed_query for SemanticChunker."""

    def __init__(self, model_name: str = EMBEDDINGS_MODEL):
        self.model = SentenceTransformer(model_name)

    def embed_documents(self, texts: List[str]) -> List[List[float]]:
        """Return embeddings for a list of texts."""
        embs = self.model.encode(texts, convert_to_numpy=True)
        return embs.tolist()

    def embed_query(self, text: str) -> List[float]:
        """Return embedding for a single query string."""
        return self.model.encode([text], convert_to_numpy=True)[0].tolist()

    def __call__(self, text: str) -> List[float]:
        """Make the wrapper callable for FAISS."""
        return self.embed_query(text)


class RAGManager:
    """
    Manages RAG operations for transcript and textbook with semantic chunking and persistent FAISS.
    Enhanced to support adaptive k values and quality metrics.
    """

    def __init__(self):
        self.embeddings = SentenceTransformerWrapper()
        self.transcript_store = None
        self.textbook_store = None

        self.semantic_splitter = SemanticChunker(
            self.embeddings,
            breakpoint_threshold_type="percentile",
            breakpoint_threshold_amount=95,
        )

    def _store_path(self, source: str) -> str:
        """Return path for a persistent FAISS store directory."""
        return os.path.join(FAISS_DIR, f"{source}_store")

    def _load_or_create_store(self, file_path: str, source: str) -> FAISS:
        """Load existing FAISS index or create new one."""
        store_path = self._store_path(source)
        if os.path.exists(store_path):
            store = FAISS.load_local(store_path, self.embeddings, allow_dangerous_deserialization=True)
            return store

        # Create new store
        with open(file_path, "r", encoding="utf-8") as f:
            content = f.read()

        chunks = self.semantic_splitter.split_text(content)
        documents = [
            Document(page_content=chunk, metadata={"source": source, "chunk_id": i})
            for i, chunk in enumerate(chunks)
        ]

        store = FAISS.from_documents(documents, self.embeddings)
        os.makedirs(store_path, exist_ok=True)
        store.save_local(store_path)
        return store

    def load_transcript(self, file_path: str):
        """Load or build persistent FAISS store for transcript."""
        self.transcript_store = self._load_or_create_store(file_path, "transcript")

    def load_textbook(self, file_path: str):
        """Load or build persistent FAISS store for textbook."""
        self.textbook_store = self._load_or_create_store(file_path, "textbook")

    def _to_percentage(self, similarity: float) -> float:
        return max(0.0, min(similarity, 1.0)) * 100

    def _label_similarity_pct(self, value: float) -> str:
        if value >= 95:
            return "Excellent match"
        if value >= 70:
            return "Good match"
        if value >= 50:
            return "Moderate match"
        return "Poor match"

    def _cosine_similarity(self, a: List[float], b: List[float]) -> float:
        a_vec = np.array(a)
        b_vec = np.array(b)
        denom = np.linalg.norm(a_vec) * np.linalg.norm(b_vec)
        if denom == 0:
            return 0.0
        return float(np.dot(a_vec, b_vec) / denom)

    def _chunk_similarity_details(self, docs: List[Document], query_embedding: List[float]) -> List[Tuple[str, float]]:
        if not docs:
            return []
        doc_embeddings = self.embeddings.embed_documents([doc.page_content for doc in docs])
        return [
            (doc.page_content, self._cosine_similarity(query_embedding, doc_embedding))
            for doc, doc_embedding in zip(docs, doc_embeddings)
        ]

    def search_relevant_content(
        self, query: str, k: int = 3, use_transcript: bool = True, use_textbook: bool = True
    ) -> Dict[str, List[Tuple[str, float]]]:
        results = {"transcript": [], "textbook": []}
        query_embedding = self.embeddings.embed_query(query)
        if use_transcript and self.transcript_store:
            transcript_hits = self.transcript_store.similarity_search_with_score(query, k=k)
            transcript_docs = [doc for doc, _ in transcript_hits]
            results["transcript"] = self._chunk_similarity_details(transcript_docs, query_embedding)
        if use_textbook and self.textbook_store:
            textbook_hits = self.textbook_store.similarity_search_with_score(query, k=k)
            textbook_docs = [doc for doc, _ in textbook_hits]
            results["textbook"] = self._chunk_similarity_details(textbook_docs, query_embedding)
        return results

    def _calculate_quality_metrics(self, results: List[Tuple[str, float]]) -> Dict:
        if not results:
            return {
                "count": 0,
                "avg_relevance": 0.0,
                "best_relevance": 0.0,
                "worst_relevance": 0.0,
                "avg_label": "Poor match",
                "best_label": "Poor match",
                "worst_label": "Poor match",
                "chunks": [],
            }
        percentages = [self._to_percentage(similarity) for _, similarity in results]
        chunk_details = [
            {"index": idx, "percentage": pct, "label": self._label_similarity_pct(pct)}
            for idx, pct in enumerate(percentages, 1)
        ]
        avg_pct = sum(percentages) / len(percentages)
        best_pct = max(percentages)
        worst_pct = min(percentages)
        return {
            "count": len(results),
            "avg_relevance": avg_pct,
            "best_relevance": best_pct,
            "worst_relevance": worst_pct,
            "avg_label": self._label_similarity_pct(avg_pct),
            "best_label": self._label_similarity_pct(best_pct),
            "worst_label": self._label_similarity_pct(worst_pct),
            "chunks": chunk_details,
        }

    def format_rag_context(
        self, query: str, k: int = 2, use_transcript: bool = True, use_textbook: bool = True
    ) -> str:
        """
        Format the RAG results into a context string with clear source attribution.
        DEPRECATED: Use format_rag_context_with_quality for quality metrics.
        """
        context, _ = self.format_rag_context_with_quality(query, k, use_transcript, use_textbook)
        return context

    def format_rag_context_with_quality(
        self, query: str, k: int = 2, use_transcript: bool = True, use_textbook: bool = True
    ) -> Tuple[str, Dict]:
        """
        Format the RAG results into a context string and return quality metrics.

        Returns:
            Tuple of (formatted_context, quality_metrics)
            quality_metrics structure: {
                "transcript": {"count": int, "avg_relevance": float, "best_relevance": float},
                "textbook": {...}
            }
        """
        results = self.search_relevant_content(query, k=k, use_transcript=use_transcript, use_textbook=use_textbook)
        parts = []
        quality_metrics = {}

        if results["transcript"]:
            quality_metrics["transcript"] = self._calculate_quality_metrics(results["transcript"])
            parts.append("\n=== Relevant Lecture Content (Semantic Chunks) ===")
            for i, (text, similarity) in enumerate(results["transcript"], 1):
                similarity_pct = self._to_percentage(similarity)
                label = self._label_similarity_pct(similarity_pct)
                parts.append(f"\n[Transcript Excerpt {i} - Relevance: {similarity_pct:.1f}% ({label})]\n{text.strip()}")

        if results["textbook"]:
            quality_metrics["textbook"] = self._calculate_quality_metrics(results["textbook"])
            parts.append("\n\n=== Relevant Textbook Content (Semantic Chunks) ===")
            for i, (text, similarity) in enumerate(results["textbook"], 1):
                similarity_pct = self._to_percentage(similarity)
                label = self._label_similarity_pct(similarity_pct)
                parts.append(f"\n[Textbook Excerpt {i} - Relevance: {similarity_pct:.1f}% ({label})]\n{text.strip()}")

        formatted_context = "\n".join(parts) if parts else ""
        return formatted_context, quality_metrics

    def log_similarity_metrics(self, query: str, quality_metrics: Dict[str, Dict]) -> None:
        if not quality_metrics:
            return
        timestamp = datetime.utcnow().isoformat()
        lines = [f"[{timestamp}] Query: {query}"]
        for source, metrics in quality_metrics.items():
            lines.append(
                f"  {source.title()}: avg {metrics['avg_relevance']:.1f}% ({metrics['avg_label']}), "
                f"best {metrics['best_relevance']:.1f}% ({metrics['best_label']}), "
                f"worst {metrics['worst_relevance']:.1f}% ({metrics['worst_label']})"
            )
            for chunk in metrics.get("chunks", []):
                lines.append(f"    Chunk {chunk['index']}: {chunk['percentage']:.1f}% ({chunk['label']})")
        lines.append("")
        with open(SIMILARITY_LOG_PATH, "a", encoding="utf-8") as file:
            file.write("\n".join(lines))