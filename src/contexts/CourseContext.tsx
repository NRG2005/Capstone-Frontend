import { createContext, useContext, useState, ReactNode } from 'react';

interface CourseContent {
  fundamentals: {
    slides: boolean;
    notes: boolean;
    video: boolean;
    mcq: boolean;
  };
}

interface CourseContextType {
  courseContent: CourseContent;
  uploadSlides: () => void;
  uploadNotes: () => void;
  uploadVideo: () => void;
  uploadMCQ: () => void;
  resetCourseContent: () => void;
}

const CourseContext = createContext<CourseContextType | undefined>(undefined);

export function CourseProvider({ children }: { children: ReactNode }) {
  const [courseContent, setCourseContent] = useState<CourseContent>({
    fundamentals: {
      slides: false,
      notes: false,
      video: false,
      mcq: false
    }
  });

  const uploadSlides = () => {
    setCourseContent(prev => ({
      ...prev,
      fundamentals: {
        ...prev.fundamentals,
        slides: true
      }
    }));
  };

  const uploadNotes = () => {
    setCourseContent(prev => ({
      ...prev,
      fundamentals: {
        ...prev.fundamentals,
        notes: true
      }
    }));
  };

  const uploadVideo = () => {
    setCourseContent(prev => ({
      ...prev,
      fundamentals: {
        ...prev.fundamentals,
        video: true
      }
    }));
  };

  const uploadMCQ = () => {
    setCourseContent(prev => ({
      ...prev,
      fundamentals: {
        ...prev.fundamentals,
        mcq: true
      }
    }));
  };

  const resetCourseContent = () => {
    setCourseContent({
      fundamentals: {
        slides: false,
        notes: false,
        video: false,
        mcq: false
      }
    });
  };

  return (
    <CourseContext.Provider value={{
      courseContent,
      uploadSlides,
      uploadNotes,
      uploadVideo,
      uploadMCQ,
      resetCourseContent
    }}>
      {children}
    </CourseContext.Provider>
  );
}

export function useCourse() {
  const context = useContext(CourseContext);
  if (context === undefined) {
    throw new Error('useCourse must be used within a CourseProvider');
  }
  return context;
}
