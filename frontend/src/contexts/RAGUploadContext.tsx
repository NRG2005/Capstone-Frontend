import { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { apiUrl } from '@/config/api';

export interface UploadedDocument {
  id: string;
  courseId: string;
  courseName: string;
  docType: 'transcript' | 'textbook' | 'slides' | 'notes';
  topic?: string;
  fileName: string;
  uploadedAt: string;
  status: 'uploading' | 'success' | 'error';
  errorMessage?: string;
}

interface RAGUploadContextType {
  uploads: UploadedDocument[];
  isUploading: boolean;
  uploadDocument: (file: File, courseId: string, courseName: string, docType: string, topic?: string) => Promise<void>;
  getUploadsByCoursAndType: (courseId: string, docType: string) => UploadedDocument[];
  clearUploads: () => void;
}

const RAGUploadContext = createContext<RAGUploadContextType | undefined>(undefined);

export function RAGUploadProvider({ children }: { children: ReactNode }) {
  const [uploads, setUploads] = useState<UploadedDocument[]>(() => {
    // Load from localStorage on mount
    const saved = localStorage.getItem('rag_uploads');
    return saved ? JSON.parse(saved) : [];
  });

  const [isUploading, setIsUploading] = useState(false);

  // Save to localStorage whenever uploads change
  useEffect(() => {
    localStorage.setItem('rag_uploads', JSON.stringify(uploads));
    // Trigger a custom event so other components know about the update
    window.dispatchEvent(new Event('rag_uploads_updated'));
  }, [uploads]);

  const uploadDocument = async (
    file: File,
    courseId: string,
    courseName: string,
    docType: string,
    topic?: string
  ) => {
    const uploadId = `${Date.now()}-${Math.random()}`;
    const newUpload: UploadedDocument = {
      id: uploadId,
      courseId,
      courseName,
      docType: docType as 'transcript' | 'textbook' | 'slides' | 'notes',
      topic,
      fileName: file.name,
      uploadedAt: new Date().toISOString(),
      status: 'uploading'
    };

    setUploads(prev => [...prev, newUpload]);
    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('course_id', courseId);
      formData.append('doc_type', docType);
      formData.append('user_id', 'student_test');
      if (topic) {
        formData.append('topic', topic);
      }

      const response = await fetch(apiUrl('/api/upload'), {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error(`Upload failed: ${response.statusText}`);
      }

      // Update upload status to success
      setUploads(prev =>
        prev.map(u =>
          u.id === uploadId ? { ...u, status: 'success' } : u
        )
      );
      
      // Dispatch event so listeners know uploads changed
      console.log('[RAG Context] Upload successful, dispatching event');
      setTimeout(() => {
        window.dispatchEvent(new Event('rag_uploads_updated'));
      }, 100);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('[RAG Context] Upload failed:', errorMessage);
      setUploads(prev =>
        prev.map(u =>
          u.id === uploadId ? { ...u, status: 'error', errorMessage } : u
        )
      );
    } finally {
      setIsUploading(false);
    }
  };

  const getUploadsByCoursAndType = (courseId: string, docType: string) => {
    const filtered = uploads.filter(u => {
      const match = u.courseId === courseId && u.docType === docType;
      console.log(`[RAG Context] Checking upload: courseId=${u.courseId} (${courseId}), docType=${u.docType} (${docType}), match=${match}`);
      return match;
    });
    console.log(`[RAG Context] getUploadsByCoursAndType(${courseId}, ${docType}) returned ${filtered.length} items`);
    return filtered;
  };

  const clearUploads = () => {
    setUploads([]);
    localStorage.removeItem('rag_uploads');
  };

  return (
    <RAGUploadContext.Provider
      value={{
        uploads,
        isUploading,
        uploadDocument,
        getUploadsByCoursAndType,
        clearUploads
      }}
    >
      {children}
    </RAGUploadContext.Provider>
  );
}

export function useRAGUpload() {
  const context = useContext(RAGUploadContext);
  if (!context) {
    throw new Error('useRAGUpload must be used within RAGUploadProvider');
  }
  return context;
}