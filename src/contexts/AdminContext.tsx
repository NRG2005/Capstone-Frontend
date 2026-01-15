import { createContext, useContext, useState, ReactNode } from 'react';

interface AdminState {
  uploadedVideo: File | null;
  videoName: string;
  generatedContent: {
    transcript: boolean;
    topics: boolean;
    slides: boolean;
    notes: boolean;
    mcq: boolean;
  };
}

interface AdminContextType {
  adminState: AdminState;
  setUploadedVideo: (file: File | null, name: string) => void;
  setGeneratedContent: (content: Partial<AdminState['generatedContent']>) => void;
  resetAdminState: () => void;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export function AdminProvider({ children }: { children: ReactNode }) {
  const [adminState, setAdminState] = useState<AdminState>({
    uploadedVideo: null,
    videoName: "",
    generatedContent: {
      transcript: false,
      topics: false,
      slides: false,
      notes: false,
      mcq: false
    }
  });

  const setUploadedVideo = (file: File | null, name: string) => {
    setAdminState(prev => ({
      ...prev,
      uploadedVideo: file,
      videoName: name
    }));
  };

  const setGeneratedContent = (content: Partial<AdminState['generatedContent']>) => {
    setAdminState(prev => ({
      ...prev,
      generatedContent: {
        ...prev.generatedContent,
        ...content
      }
    }));
  };

  const resetAdminState = () => {
    setAdminState({
      uploadedVideo: null,
      videoName: "",
      generatedContent: {
        transcript: false,
        topics: false,
        slides: false,
        notes: false,
        mcq: false
      }
    });
  };

  return (
    <AdminContext.Provider value={{
      adminState,
      setUploadedVideo,
      setGeneratedContent,
      resetAdminState
    }}>
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const context = useContext(AdminContext);
  if (context === undefined) {
    throw new Error('useAdmin must be used within an AdminProvider');
  }
  return context;
}
