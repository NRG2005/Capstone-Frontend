import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Layout } from "./components/Layout";
import { AdminProvider } from "./contexts/AdminContext";
import { CourseProvider } from "./contexts/CourseContext";
import { RAGUploadProvider } from "./contexts/RAGUploadContext";
import Homepage from "./pages/Homepage";
import Courses from "./pages/Courses";
import CourseDetail from "./pages/CourseDetail";
import UserProfile from "./pages/UserProfile";
import AdminDashboard from "./pages/AdminDashboard";
import AdminVideoPlayer from "./pages/AdminVideoPlayer";
import NotFound from "./pages/NotFound";
import { AvLanding } from "./modules/av-summary/features/landing/AvLanding";
import { SessionShell as AvSessionShell } from "./modules/av-summary/features/SessionShell";
import LectureSummarizer from "./modules/lecture-summarizer/LectureSummarizer";
import AssignmentGenerator from "./modules/assignment-generator/AssignmentGenerator";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AdminProvider>
          <CourseProvider>
            <RAGUploadProvider>
              <Layout>
                <Routes>
                  <Route path="/" element={<Homepage />} />
                  <Route path="/courses" element={<Courses />} />
                  <Route path="/course/:courseId" element={<CourseDetail />} />
                  <Route path="/profile" element={<UserProfile />} />
                  <Route path="/admin" element={<AdminDashboard />} />
                  <Route path="/admin/video-player" element={<AdminVideoPlayer />} />
                  {/* Teaching tools — one tab each in the sidebar */}
                  <Route path="/av-summary" element={<AvLanding />} />
                  <Route path="/av-summary/s/:sessionId" element={<AvSessionShell />} />
                  <Route path="/lecture-summarizer/*" element={<LectureSummarizer />} />
                  <Route path="/assignment-generator/*" element={<AssignmentGenerator />} />
                  {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Layout>
            </RAGUploadProvider>
          </CourseProvider>
        </AdminProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
