"""
RAG utilities for transcript and textbook processing with semantic chunking.
Persistent FAISS stores so embeddings aren't recomputed on every run.
"""

import os
from typing import List, Dict, Tuple
# Use regular text splitter instead of SemanticChunker
# NEW, CORRECT IMPORT
from langchain_text_splitters import RecursiveCharacterTextSplitter as SemanticChunker
from langchain_community.vectorstores import FAISS
from langchain_core.documents import Document
from sentence_transformers import SentenceTransformer

EMBEDDINGS_MODEL = "all-MiniLM-L6-v2"
FAISS_DIR = "faiss_stores"  # directory to persist FAISS indexes

os.makedirs(FAISS_DIR, exist_ok=True)


class SentenceTransformerWrapper:
    """Wrap SentenceTransformer to provide embed_documents / embed_query for SemanticChunker."""

    def __init__(self, model_name: str = EMBEDDINGS_MODEL):
        # SentenceTransformer loads the model locally (no remote API calls)
        self.model = SentenceTransformer(model_name)

    def embed_documents(self, texts: List[str]) -> List[List[float]]:
        """
        Return embeddings for a list of texts.
        SemanticChunker expects an object with embed_documents(...) signature.
        """
        embs = self.model.encode(texts, convert_to_numpy=True)
        return embs.tolist()

    def embed_query(self, text: str) -> List[float]:
        """Return embedding for a single query string."""
        return self.model.encode([text], convert_to_numpy=True)[0].tolist()

    # ✅ Make the wrapper callable for FAISS
    def __call__(self, text: str) -> List[float]:
        return self.embed_query(text)


class RAGManager:
    """
    Manages RAG operations for transcript and textbook with text chunking and persistent FAISS.

    Usage:
      rm = RAGManager()
      rm.load_transcript("transcript.txt")
      rm.load_textbook("textbook.txt")
      ctx = rm.format_rag_context("explain convolution", k=2)
    """

    def __init__(self):
        self.embeddings = SentenceTransformerWrapper()
        # vector stores (LangChain's FAISS wrapper)
        self.transcript_store = None
        self.textbook_store = None

        # Use regular text splitter instead of SemanticChunker
        # Use regular text splitter instead of SemanticChunker
        self.semantic_splitter = SemanticChunker(  # <--- Change this name
            chunk_size=1000,
            chunk_overlap=200,
            length_function=len,
        )

    def _store_path(self, source: str) -> str:
        """Return path for a persistent FAISS store directory for a given source."""
        return os.path.join(FAISS_DIR, f"{source}_store")

    def _load_or_create_store(self, file_path: str, source: str) -> FAISS:
        """
        If a saved FAISS index exists for the source, load it.
        Otherwise: split->embed->index and save.
        """
        store_path = self._store_path(source)
        if os.path.exists(store_path):
            # load_local expects directory path used by save_local
            store = FAISS.load_local(store_path, self.embeddings, allow_dangerous_deserialization=True)
            return store

        # Create: read file -> semantic chunk -> documents -> FAISS -> save
        with open(file_path, "r", encoding="utf-8") as f:
            content = f.read()

        chunks = self.semantic_splitter.split_text(content)
        documents = [
            Document(page_content=chunk, metadata={"source": source, "chunk_id": i})
            for i, chunk in enumerate(chunks)
        ]

        store = FAISS.from_documents(documents, self.embeddings)
        # Ensure directory exists and save
        os.makedirs(store_path, exist_ok=True)
        store.save_local(store_path)
        return store

    def load_transcript(self, file_path: str):
        """Load or build persistent FAISS store for transcript."""
        self.transcript_store = self._load_or_create_store(file_path, "transcript")

    def load_textbook(self, file_path: str):
        """Load or build persistent FAISS store for textbook."""
        self.textbook_store = self._load_or_create_store(file_path, "textbook")

    def search_relevant_content(
        self, query: str, k: int = 3, use_transcript: bool = True, use_textbook: bool = True
    ) -> Dict[str, List[Tuple[str, float]]]:
        """
        Search for relevant content returning (text, score) tuples.
        Scores follow the vectorstore's similarity scoring (lower better or higher depending on backend),
        we simply pass them through.
        """
        results = {"transcript": [], "textbook": []}
        if use_transcript and self.transcript_store:
            transcript_results = self.transcript_store.similarity_search_with_score(query, k=k)
            results["transcript"] = [(doc.page_content, score) for doc, score in transcript_results]
        if use_textbook and self.textbook_store:
            textbook_results = self.textbook_store.similarity_search_with_score(query, k=k)
            results["textbook"] = [(doc.page_content, score) for doc, score in textbook_results]
        return results

    def format_rag_context(
        self, query: str, k: int = 2, use_transcript: bool = True, use_textbook: bool = True
    ) -> str:
        """Format the RAG results into a context string suitable for system prompt."""
        results = self.search_relevant_content(query, k=k, use_transcript=use_transcript, use_textbook=use_textbook)
        parts = []
        if results["transcript"]:
            parts.append("\n=== Relevant Lecture Content (Semantic Chunks) ===")
            for i, (text, score) in enumerate(results["transcript"], 1):
                similarity_pct = max(0, (1 - score) * 100) if isinstance(score, (float, int)) else 0
                parts.append(f"\n[Transcript Excerpt {i} - Relevance: {similarity_pct:.1f}%]\n{text.strip()}")
        if results["textbook"]:
            parts.append("\n=== Relevant Textbook Content (Semantic Chunks) ===")
            for i, (text, score) in enumerate(results["textbook"], 1):
                similarity_pct = max(0, (1 - score) * 100) if isinstance(score, (float, int)) else 0
                parts.append(f"\n[Textbook Excerpt {i} - Relevance: {similarity_pct:.1f}%]\n{text.strip()}")
        return "\n".join(parts) if parts else ""
