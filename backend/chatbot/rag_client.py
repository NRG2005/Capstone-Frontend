"""
Course knowledge-base client used by the chatbot graph.

Queries the Supabase + pgvector RAG service **in-process** (no HTTP hop); if the
hosted database is unreachable it falls back to keyword search over the bundled
files in ./data so /tr and /tb never return empty context.
"""

import os
import re
from pathlib import Path
from typing import List, Dict, Optional


class RAGAPIClient:
    """
    Client for querying the production RAG API
    
    Usage:
        rag = RAGAPIClient('http://localhost:5003')
        results = rag.search_transcript('What is covariate shift?', k=5)
    """
    
    def __init__(self):
        self.course_id = os.getenv('RAG_COURSE_ID', 'responsible_ai')
        self.local_data_dir = Path(__file__).parent / 'data'
    
    def _query_rag(
        self,
        query: str,
        doc_types: List[str] = None,
        k: int = 5,
        min_similarity: float = 0.0
    ) -> Dict:
        """
        Internal method to query RAG API
        
        Args:
            query: Search query
            doc_types: Filter by document types
            k: Number of results
            min_similarity: Minimum similarity threshold
            
        Returns:
            API response with results and metrics
        """
        try:
            from ..rag.service import get_rag_service
            data = get_rag_service().query(
                course_id=self.course_id,
                query_text=query,
                k=k,
                doc_types=doc_types,
                min_similarity=min_similarity,
            )
            if data.get('results'):
                return data

            quality = data.get('metrics', {}).get('quality_label', '')
            if quality.startswith('Error:') or quality in {'No results', 'No documents found'}:
                fallback = self._local_fallback(query, doc_types, k)
                if fallback:
                    return fallback
            return data
        except Exception as e:
            print(f"[RAG] Error querying knowledge base: {e}")
            fallback = self._local_fallback(query, doc_types, k)
            if fallback:
                return fallback
            return {
                'results': [],
                'metrics': {'total_results': 0, 'avg_similarity': 0.0,
                            'quality_label': f'Error: {str(e)}'}
            }

    def _local_fallback(self, query, doc_types, k):
        results = self._query_local_files(query, doc_types=doc_types, k=k)
        if not results:
            return None
        return {
            'results': results,
            'metrics': {
                'total_results': len(results),
                'avg_similarity': round(sum(r['similarity'] for r in results) / len(results) * 100, 1),
                'quality_label': 'Local fallback',
            },
        }

    def search_transcript(self, query: str, k: int = 5) -> List[Dict]:
        """
        Search transcript documents
        
        Args:
            query: Search query
            k: Number of results
            
        Returns:
            List of matching chunks with text and metadata
        """
        response = self._query_rag(query, doc_types=['transcript'], k=k)
        return response.get('results', [])
    
    def search_textbook(self, query: str, k: int = 5) -> List[Dict]:
        """
        Search textbook documents
        
        Args:
            query: Search query
            k: Number of results
            
        Returns:
            List of matching chunks
        """
        response = self._query_rag(query, doc_types=['textbook'], k=k)
        return response.get('results', [])
    
    def search_all(self, query: str, k: int = 3) -> Dict:
        """
        Search all document types
        
        Args:
            query: Search query
            k: Number of results per document type
            
        Returns:
            Dict with results from all document types
        """
        response = self._query_rag(query, doc_types=None, k=k)
        
        # Group results by doc_type
        results_by_type = {}
        for result in response.get('results', []):
            doc_type = result.get('doc_type')
            if doc_type not in results_by_type:
                results_by_type[doc_type] = []
            results_by_type[doc_type].append(result)
        
        return results_by_type
    
    def get_health(self) -> Dict:
        """Knowledge-base health (does the hosted database answer?)."""
        try:
            from ..rag.service import get_rag_service
            get_rag_service().get_courses()
            return {'status': 'healthy'}
        except Exception as e:
            return {'status': 'unhealthy', 'error': str(e)}

    def _query_local_files(self, query: str, doc_types: List[str] = None, k: int = 5) -> List[Dict]:
        """
        Last-resort local retrieval for development/offline use.

        Supabase remains the primary source. This prevents /tr and /tb
        from returning empty context when the local machine cannot resolve
        the hosted database during demos.
        """
        file_map = {
            'transcript': self.local_data_dir / 'ipcvtranscript.txt',
            'textbook': self.local_data_dir / 'ipcvtb.txt',
        }
        selected_types = doc_types or list(file_map.keys())
        query_terms = self._tokenize(query)
        if not query_terms:
            return []

        results = []
        for doc_type in selected_types:
            path = file_map.get(doc_type)
            if not path or not path.exists():
                continue

            text = path.read_text(encoding='utf-8', errors='ignore')
            for chunk in self._chunk_text(text):
                chunk_terms = self._tokenize(chunk)
                if not chunk_terms:
                    continue

                overlap = len(query_terms.intersection(chunk_terms))
                phrase_bonus = 2 if query.lower() in chunk.lower() else 0
                score = (overlap + phrase_bonus) / max(len(query_terms), 1)
                if score <= 0:
                    continue

                results.append({
                    'text': chunk,
                    'similarity': min(0.95, 0.35 + score),
                    'doc_type': doc_type,
                    'title': path.name,
                })

        results.sort(key=lambda item: item['similarity'], reverse=True)
        return results[:k]

    @staticmethod
    def _tokenize(text: str) -> set:
        stop_words = {
            'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from',
            'how', 'in', 'is', 'it', 'of', 'on', 'or', 'that', 'the', 'to',
            'what', 'when', 'where', 'which', 'who', 'why', 'with',
        }
        return {
            token
            for token in re.findall(r"[a-zA-Z][a-zA-Z0-9_-]{2,}", text.lower())
            if token not in stop_words
        }

    @staticmethod
    def _chunk_text(text: str, chunk_size: int = 1200, overlap: int = 200) -> List[str]:
        chunks = []
        start = 0
        while start < len(text):
            end = min(len(text), start + chunk_size)
            chunk = text[start:end]
            if end < len(text):
                break_at = max(chunk.rfind('.'), chunk.rfind('\n'))
                if break_at > chunk_size * 0.5:
                    chunk = chunk[:break_at + 1]
                    end = start + break_at + 1
            clean = chunk.strip()
            if len(clean) > 50:
                chunks.append(clean)
            # Always advance forward; if we've reached the end, break
            if end >= len(text):
                break
            start = end - overlap
        return chunks
    
    def format_results_for_llm(self, results: List[Dict]) -> str:
        """
        Format search results for LLM context
        
        Args:
            results: List of search results
            
        Returns:
            Formatted string for LLM prompt
        """
        if not results:
            return "No relevant information found in the knowledge base."
        
        context_parts = []
        for i, result in enumerate(results, 1):
            similarity = result.get('similarity', 0) * 100
            source = result.get('doc_type', 'unknown')
            text = result.get('text', '')
            
            context_parts.append(
                f"[Source {i} - {source} ({similarity:.1f}% relevant)]:\n{text}\n"
            )
        
        return "\n".join(context_parts)


_rag_client = None


def get_rag_client() -> RAGAPIClient:
    """Process-wide client instance."""
    global _rag_client
    if _rag_client is None:
        _rag_client = RAGAPIClient()
    return _rag_client
