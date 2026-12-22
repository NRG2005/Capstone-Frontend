"""
PRODUCTION RAG SERVICE - Pure Supabase + pgvector

Everything in PostgreSQL. No local storage.

Architecture:
- PostgreSQL with pgvector extension (vector embeddings)
- Supabase cloud hosting (free tier)
- All data in database (metadata + vectors)
"""

import os
import numpy as np
from typing import List, Dict, Optional
from datetime import datetime
from sentence_transformers import SentenceTransformer
from supabase import create_client, Client


class ProductionRAGService:
    """
    Pure Supabase + pgvector RAG Service
    
    All operations use PostgreSQL with pgvector extension.
    No local FAISS files.
    
    Usage:
        rag = ProductionRAGService()
        rag.add_document('responsible_ai', 'transcript', content)
        results = rag.query('responsible_ai', 'What is robustness?', k=5)
    """
    
    def __init__(self, embedding_model: str = 'all-MiniLM-L6-v2'):
        """Initialize RAG service with Supabase"""
        
        # Get credentials from environment (loaded at runtime)
        supabase_url = os.getenv('SUPABASE_URL')
        supabase_key = os.getenv('SUPABASE_KEY')
        
        # Verify Supabase credentials
        if not supabase_url or not supabase_key:
            raise ValueError(
                "SUPABASE_URL and SUPABASE_KEY must be set in .env file\n"
                "Get them from: https://supabase.com/dashboard/project/_/settings/api"
            )
        
        # Initialize embedding model
        print(f"[RAG Service] Loading embedding model: {embedding_model}")
        self.embedding_model = SentenceTransformer(embedding_model)
        self.embedding_dim = self.embedding_model.get_sentence_embedding_dimension()
        
        # Connect to Supabase
        self.supabase: Client = create_client(supabase_url, supabase_key)
        print(f"[RAG Service] ✅ Connected to Supabase: {supabase_url[:30]}...")
        print(f"[RAG Service] ✅ Embedding dimension: {self.embedding_dim}")
    
    def add_document(
        self,
        course_id: str,
        doc_type: str,
        content: str,
        title: str = None,
        uploaded_by: str = 'system',
        chunk_size: int = 1000,
        chunk_overlap: int = 200
    ) -> Dict:
        """
        Add a document to the RAG system
        
        Stores everything in PostgreSQL:
        1. Document metadata in 'documents' table
        2. Text chunks + embeddings in 'chunks' table (with pgvector)
        
        Args:
            course_id: Course identifier
            doc_type: Document type (transcript, textbook, notes, etc.)
            content: Full text content
            title: Document title
            uploaded_by: User who uploaded
            chunk_size: Characters per chunk
            chunk_overlap: Overlap between chunks
            
        Returns:
            {
                'status': 'success',
                'chunks_created': int,
                'document_id': int
            }
        """
        try:
            print(f"[RAG Service] Adding document: {course_id}/{doc_type}")
            
            # 1. Chunk the text
            chunks = self._chunk_text(content, chunk_size, chunk_overlap)
            print(f"[RAG Service] Created {len(chunks)} chunks")
            
            # 2. Generate embeddings for all chunks
            print(f"[RAG Service] Generating embeddings...")
            embeddings = self.embedding_model.encode(chunks, show_progress_bar=False)
            embeddings = embeddings.tolist()  # Convert to list for JSON
            
            # 3. Insert/update document metadata
            doc_data = {
                'course_id': course_id,
                'doc_type': doc_type,
                'title': title or f'{course_id}_{doc_type}',
                'chunk_count': len(chunks),
                'uploaded_by': uploaded_by,
                'indexed_at': datetime.now().isoformat()
            }
            
            # Upsert document (insert or update if exists)
            doc_response = self.supabase.table('documents').upsert(
                doc_data,
                on_conflict='course_id,doc_type'
            ).execute()
            
            if not doc_response.data:
                raise Exception("Failed to insert document metadata")
            
            document_id = doc_response.data[0]['id']
            print(f"[RAG Service] Document ID: {document_id}")
            
            # 4. Delete old chunks for this document (if updating)
            self.supabase.table('chunks').delete().eq(
                'document_id', document_id
            ).execute()
            
            # 5. Insert chunks with embeddings
            print(f"[RAG Service] Inserting chunks into database...")
            
            chunk_data = []
            for i, (chunk_text, embedding) in enumerate(zip(chunks, embeddings)):
                chunk_data.append({
                    'document_id': document_id,
                    'chunk_text': chunk_text,
                    'chunk_index': i,
                    'embedding': embedding  # pgvector will handle this
                })
            
            # Insert in batches of 100 (Supabase limit)
            batch_size = 100
            for i in range(0, len(chunk_data), batch_size):
                batch = chunk_data[i:i + batch_size]
                self.supabase.table('chunks').insert(batch).execute()
                print(f"[RAG Service] Inserted chunks {i}-{min(i+batch_size, len(chunk_data))}/{len(chunk_data)}")
            
            print(f"[RAG Service] ✅ Document indexed successfully")
            
            return {
                'status': 'success',
                'chunks_created': len(chunks),
                'document_id': document_id
            }
            
        except Exception as e:
            print(f"[RAG Service] ❌ Error adding document: {e}")
            return {
                'status': 'error',
                'error': str(e)
            }
    
    def query(
        self,
        course_id: str,
        query_text: str,
        k: int = 5,
        doc_types: List[str] = None,
        min_similarity: float = 0.0
    ) -> Dict:
        """
        Query the RAG system using pgvector similarity search
        
        Args:
            course_id: Course to search
            query_text: Search query
            k: Number of results
            doc_types: Filter by document types (None = all)
            min_similarity: Minimum similarity threshold (0-1)
            
        Returns:
            {
                'results': [
                    {
                        'text': str,
                        'similarity': float,
                        'doc_type': str,
                        'title': str
                    },
                    ...
                ],
                'metrics': {
                    'total_results': int,
                    'avg_similarity': float,
                    'quality_label': str
                }
            }
        """
        try:
            # 1. Generate query embedding
            query_embedding = self.embedding_model.encode([query_text])[0].tolist()
            
            # 2. Build query with filters
            # Get documents for this course
            doc_query = self.supabase.table('documents').select('id, title, doc_type').eq(
                'course_id', course_id
            )
            
            if doc_types:
                doc_query = doc_query.in_('doc_type', doc_types)
            
            docs_response = doc_query.execute()
            
            if not docs_response.data:
                return {
                    'results': [],
                    'metrics': {
                        'total_results': 0,
                        'avg_similarity': 0.0,
                        'quality_label': 'No documents found'
                    }
                }
            
            # Get document IDs
            doc_ids = [doc['id'] for doc in docs_response.data]
            doc_info = {doc['id']: doc for doc in docs_response.data}
            
            # 3. Vector similarity search using pgvector
            results = []
            for doc_id in doc_ids:
                # Get chunks for this document with similarity
                chunks_response = self.supabase.rpc(
                    'match_chunks',
                    {
                        'query_embedding': query_embedding,
                        'match_doc_id': doc_id,
                        'match_count': k
                    }
                ).execute()
                
                if chunks_response.data:
                    for chunk in chunks_response.data:
                        # Convert distance to similarity (0-1 scale)
                        similarity = 1 / (1 + chunk['distance'])
                        
                        if similarity >= min_similarity:
                            results.append({
                                'text': chunk['chunk_text'],
                                'similarity': float(similarity),
                                'doc_type': doc_info[doc_id]['doc_type'],
                                'title': doc_info[doc_id]['title']
                            })
            
            # 4. Sort by similarity and limit
            results.sort(key=lambda x: x['similarity'], reverse=True)
            results = results[:k]
            
            # 5. Calculate metrics
            if results:
                avg_sim = sum(r['similarity'] for r in results) / len(results)
                
                if avg_sim >= 0.90:
                    quality = 'Excellent match'
                elif avg_sim >= 0.75:
                    quality = 'Good match'
                elif avg_sim >= 0.50:
                    quality = 'Fair match'
                else:
                    quality = 'Poor match'
            else:
                avg_sim = 0.0
                quality = 'No results'
            
            return {
                'results': results,
                'metrics': {
                    'total_results': len(results),
                    'avg_similarity': round(avg_sim * 100, 1),
                    'quality_label': quality
                }
            }
            
        except Exception as e:
            print(f"[RAG Service] ❌ Error querying: {e}")
            return {
                'results': [],
                'metrics': {
                    'total_results': 0,
                    'avg_similarity': 0.0,
                    'quality_label': f'Error: {str(e)}'
                }
            }
    
    def _chunk_text(self, text: str, chunk_size: int, chunk_overlap: int) -> List[str]:
        """Split text into overlapping chunks"""
        chunks = []
        start = 0
        text_len = len(text)
        
        if text_len == 0:
            return chunks

        while start < text_len:
            end = min(start + chunk_size, text_len)
            chunk = text[start:end]
            
            # Try to break at sentence boundary
            if end < text_len:
                last_period = chunk.rfind('.')
                last_newline = chunk.rfind('\n')
                break_point = max(last_period, last_newline)
                
                if break_point > chunk_size * 0.5:
                    chunk = chunk[:break_point + 1]
                    end = start + break_point + 1
            
            chunks.append(chunk.strip())
            
            # Ensure we always make progress to prevent infinite loop
            next_start = end - chunk_overlap
            start = max(next_start, start + 1)
        
        return [c for c in chunks if len(c) > 50]
    
    def get_courses(self) -> List[Dict]:
        """Get list of all courses"""
        try:
            response = self.supabase.table('courses').select('*').execute()
            return response.data
        except Exception as e:
            print(f"[RAG Service] Error getting courses: {e}")
            return []
    
    def get_course_stats(self, course_id: str) -> Dict:
        """Get statistics for a specific course"""
        try:
            # Get documents for course
            docs_response = self.supabase.table('documents').select(
                'id, doc_type, title, chunk_count'
            ).eq('course_id', course_id).execute()
            
            total_chunks = sum(doc['chunk_count'] or 0 for doc in docs_response.data)
            
            return {
                'course_id': course_id,
                'document_types': docs_response.data,
                'total_chunks': total_chunks
            }
        except Exception as e:
            print(f"[RAG Service] Error getting stats: {e}")
            return {
                'course_id': course_id,
                'document_types': [],
                'total_chunks': 0
            }


# Global instance (singleton)
_rag_service_instance = None


def get_rag_service() -> ProductionRAGService:
    """Get or create RAG service instance (singleton)"""
    global _rag_service_instance
    
    if _rag_service_instance is None:
        _rag_service_instance = ProductionRAGService()
    
    return _rag_service_instance