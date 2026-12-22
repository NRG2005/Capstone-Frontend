import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { useState, useEffect } from "react";
import { 
  ChevronRight, 
  Play, 
  FileText, 
  PenTool, 
  HelpCircle,
  Home,
  Video,
  Download,
  HelpCircle as MCQIcon,
  Presentation
} from "lucide-react";
import { useRAGUpload } from "@/contexts/RAGUploadContext";
import ResponsibleAIMCQ from "@/components/ResponsibleAIMCQ";
import SlidesViewer from "@/components/SlidesViewer";
import NotesViewer from "@/components/NotesViewer";

export default function ResponsibleAICourse({ onBack }: { onBack?: () => void }) {
  const [isMCQTestOpen, setIsMCQTestOpen] = useState(false);
  const { getUploadsByCoursAndType } = useRAGUpload();
  const [uploadedSlides, setUploadedSlides] = useState<Record<string, any[]>>({});
  const [uploadedNotes, setUploadedNotes] = useState<Record<string, any[]>>({});
  const [expandedTopic, setExpandedTopic] = useState<string | null>(null);
  const [expandedNotesTopic, setExpandedNotesTopic] = useState<string | null>(null);
  const [slidesViewerOpen, setSlidesViewerOpen] = useState(false);
  const [notesViewerOpen, setNotesViewerOpen] = useState(false);
  const [selectedSlideTopic, setSelectedSlideTopic] = useState<string | null>(null);
  const [selectedNoteTopic, setSelectedNoteTopic] = useState<string | null>(null);

  // Load uploaded slides on mount and when uploads change
  useEffect(() => {
    const loadSlides = () => {
      try {
        const slides = getUploadsByCoursAndType('responsible_ai', 'slides');
        console.log('=== SLIDES DEBUG ===');
        console.log('Raw slides from context:', slides);
        console.log('Slides type:', typeof slides);
        console.log('Slides is array:', Array.isArray(slides));
        
        const slidesByTopic: Record<string, any[]> = {};
        if (Array.isArray(slides)) {
          slides.forEach((slide, idx) => {
            console.log(`Slide ${idx}:`, slide);
            if (slide.topic) {
              if (!slidesByTopic[slide.topic]) {
                slidesByTopic[slide.topic] = [];
              }
              slidesByTopic[slide.topic].push(slide);
            }
          });
        }
        
        console.log('Organized slides by topic:', slidesByTopic);
        console.log('Topics found:', Object.keys(slidesByTopic));
        setUploadedSlides(slidesByTopic);
      } catch (error) {
        console.error('Error loading slides:', error);
      }
    };
    
    loadSlides();
    window.addEventListener('rag_uploads_updated', loadSlides);
    const interval = setInterval(loadSlides, 1000);
    return () => {
      window.removeEventListener('rag_uploads_updated', loadSlides);
      clearInterval(interval);
    };
  }, [getUploadsByCoursAndType]);

  // Load uploaded notes
  useEffect(() => {
    const loadNotes = () => {
      try {
        const notes = getUploadsByCoursAndType('responsible_ai', 'notes');
        console.log('=== NOTES DEBUG ===');
        console.log('Raw notes from context:', notes);
        console.log('Notes type:', typeof notes);
        console.log('Notes is array:', Array.isArray(notes));
        
        const notesByTopic: Record<string, any[]> = {};
        if (Array.isArray(notes)) {
          notes.forEach((note, idx) => {
            console.log(`Note ${idx}:`, note);
            if (note.topic) {
              if (!notesByTopic[note.topic]) {
                notesByTopic[note.topic] = [];
              }
              notesByTopic[note.topic].push(note);
            }
          });
        }
        
        console.log('Organized notes by topic:', notesByTopic);
        console.log('Topics found:', Object.keys(notesByTopic));
        setUploadedNotes(notesByTopic);
      } catch (error) {
        console.error('Error loading notes:', error);
      }
    };
    
    loadNotes();
    window.addEventListener('rag_uploads_updated', loadNotes);
    const interval = setInterval(loadNotes, 1000);
    return () => {
      window.removeEventListener('rag_uploads_updated', loadNotes);
      clearInterval(interval);
    };
  }, [getUploadsByCoursAndType]);

  const courseUnits = [
    {
      title: "Unit 1: AI Robustness Fundamentals - Black Swan Events and Distribution Shifts",
      active: true
    },
    {
      title: "Unit 2: Data Augmentation Techniques for Robustness",
      active: false
    },
    {
      title: "Unit 3: Robustness Evaluation and Benchmarking", 
      active: false
    },
    {
      title: "Unit 4: Practical Applications of Robust AI Systems",
      active: false
    }
  ];

  const courseMaterials = [
    {
      class: "AI capabilities, AI risks, X-risks",
      avSummary: "-",
      liveVideos: "-",
      slides: uploadedSlides["AI capabilities, AI risks, X-risks"]?.length > 0 ? "✓" : "-", 
      notes: uploadedNotes["AI capabilities, AI risks, X-risks"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "1",
      qb: "-"
    },
    {
      class: "Robustness",
      avSummary: "-",
      liveVideos: "-",
      slides: uploadedSlides["Robustness"]?.length > 0 ? "✓" : "-",
      notes: uploadedNotes["Robustness"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "RLHF, AI Alignment",
      avSummary: "-",
      liveVideos: "-", 
      slides: uploadedSlides["RLHF, AI Alignment"]?.length > 0 ? "✓" : "-",
      notes: uploadedNotes["RLHF, AI Alignment"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Machine & Graph, Unlearning",
      avSummary: "-",
      liveVideos: "-",
      slides: uploadedSlides["Machine & Graph, Unlearning"]?.length > 0 ? "✓" : "-", 
      notes: uploadedNotes["Machine & Graph, Unlearning"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Bias",
      avSummary: "-",
      liveVideos: "-",
      slides: uploadedSlides["Bias"]?.length > 0 ? "✓" : "-",
      notes: uploadedNotes["Bias"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Interpretability",
      avSummary: "-", 
      liveVideos: "-",
      slides: uploadedSlides["Interpretability"]?.length > 0 ? "✓" : "-",
      notes: uploadedNotes["Interpretability"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Privacy in ML",
      avSummary: "-", 
      liveVideos: "-",
      slides: uploadedSlides["Privacy in ML"]?.length > 0 ? "✓" : "-",
      notes: uploadedNotes["Privacy in ML"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Fairness in Machine Learning - Overview",
      avSummary: "-",
      liveVideos: "-",
      slides: uploadedSlides["Fairness in Machine Learning - Overview"]?.length > 0 ? "✓" : "-", 
      notes: uploadedNotes["Fairness in Machine Learning - Overview"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Adversarial Machine Learning & LLM Vulnerabilities",
      avSummary: "-",
      liveVideos: "-",
      slides: uploadedSlides["Adversarial Machine Learning & LLM Vulnerabilities"]?.length > 0 ? "✓" : "-",
      notes: uploadedNotes["Adversarial Machine Learning & LLM Vulnerabilities"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Text to Image Attacks",
      avSummary: "-",
      liveVideos: "-", 
      slides: uploadedSlides["Text to Image Attacks"]?.length > 0 ? "✓" : "-",
      notes: uploadedNotes["Text to Image Attacks"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Multimodal Attacks",
      avSummary: "-",
      liveVideos: "-",
      slides: uploadedSlides["Multimodal Attacks"]?.length > 0 ? "✓" : "-",
      notes: uploadedNotes["Multimodal Attacks"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Adversarial attacks on complex systems",
      avSummary: "-",
      liveVideos: "-", 
      slides: uploadedSlides["Adversarial attacks on complex systems"]?.length > 0 ? "✓" : "-",
      notes: uploadedNotes["Adversarial attacks on complex systems"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Causes",
      avSummary: "-",
      liveVideos: "-",
      slides: uploadedSlides["Causes"]?.length > 0 ? "✓" : "-",
      notes: uploadedNotes["Causes"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Defenses",
      avSummary: "-",
      liveVideos: "-", 
      slides: uploadedSlides["Defenses"]?.length > 0 ? "✓" : "-",
      notes: uploadedNotes["Defenses"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "AI Governance",
      avSummary: "-",
      liveVideos: "-",
      slides: uploadedSlides["AI Governance"]?.length > 0 ? "✓" : "-",
      notes: uploadedNotes["AI Governance"]?.length > 0 ? "✓" : "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    }
  ];  return (
    <div className="p-6 space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center space-x-2 text-sm text-muted-foreground">
        <button 
          onClick={onBack}
          className="hover:text-primary cursor-pointer"
        >
          My Courses
        </button>
        <ChevronRight className="h-4 w-4" />
        <span className="text-foreground">CS24RA501: Responsible AI - Robustness and Distribution Shifts</span>
      </div>

      {/* Course Header */}
      <div className="space-y-4">
        <h1 className="text-3xl font-bold text-primary">
          CS24RA501: Responsible AI - Robustness and Distribution Shifts
        </h1>

        {/* Unit Tabs */}
        <div className="flex flex-wrap gap-2">
          {courseUnits.map((unit, index) => (
            <Button
              key={index}
              variant={unit.active ? "default" : "outline"}
              className={`text-xs px-3 py-1.5 ${
                unit.active ? "bg-primary text-primary-foreground" : ""
              }`}
            >
              {unit.title}
            </Button>
          ))}
        </div>
      </div>

      {/* Course Materials Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-table-header text-primary-foreground">
                  <th className="text-left p-4 font-medium min-w-80">Class</th>
                  <th className="text-center p-4 font-medium min-w-28">AV Summary</th>
                  <th className="text-center p-4 font-medium min-w-28">Live Videos</th>
                  <th className="text-center p-4 font-medium min-w-24">Slides</th>
                  <th className="text-center p-4 font-medium min-w-24">Notes</th>
                  <th className="text-center p-4 font-medium min-w-32">Assignments</th>
                  <th className="text-center p-4 font-medium min-w-20">MCQ</th>
                  <th className="text-center p-4 font-medium min-w-20">QB</th>
                </tr>
              </thead>
              <tbody>
                {courseMaterials.map((material, index) => (
                  <tr
                    key={index}
                    className={`border-b hover:bg-accent/30 transition-colors ${
                      index % 2 === 1 ? "bg-table-row-alt" : ""
                    }`}
                  >
                    <td className="p-4">
                      <span className="font-medium">{material.class}</span>
                    </td>
                    <td className="p-4 text-center">
                      {material.avSummary !== "-" && (
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0 cursor-pointer hover:bg-blue-50"
                        >
                          <div className="flex items-center space-x-1">
                            <Play className="h-3 w-3 text-blue-600" />
                            <span className="text-blue-600">{material.avSummary}</span>
                          </div>
                        </Button>
                      )}
                      {material.avSummary === "-" && (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {material.liveVideos !== "-" && (
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0 cursor-pointer hover:bg-red-50"
                        >
                          <div className="flex items-center space-x-1">
                            <Video className="h-3 w-3 text-red-600" />
                            <span className="text-red-600">{material.liveVideos}</span>
                          </div>
                        </Button>
                      )}
                      {material.liveVideos === "-" && (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {material.slides !== "-" && uploadedSlides[material.class]?.length > 0 && (
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 px-2 cursor-pointer hover:bg-blue-50"
                          onClick={() => {
                            setSelectedSlideTopic(material.class);
                            setSlidesViewerOpen(true);
                          }}
                        >
                          <div className="flex items-center space-x-1">
                            <Presentation className="h-3 w-3 text-green-600" />
                            <span className="text-green-600 text-xs font-bold">✓ {uploadedSlides[material.class]?.length}</span>
                          </div>
                        </Button>
                      )}
                      {material.slides !== "-" && (!uploadedSlides[material.class] || uploadedSlides[material.class].length === 0) && (
                        <span className="text-muted-foreground">-</span>
                      )}
                      {material.slides === "-" && (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {material.notes !== "-" && uploadedNotes[material.class]?.length > 0 && (
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 px-2 cursor-pointer hover:bg-purple-50"
                          onClick={() => {
                            setSelectedNoteTopic(material.class);
                            setNotesViewerOpen(true);
                          }}
                        >
                          <div className="flex items-center space-x-1">
                            <PenTool className="h-3 w-3 text-purple-600" />
                            <span className="text-purple-600 text-xs font-bold">✓ {uploadedNotes[material.class]?.length}</span>
                          </div>
                        </Button>
                      )}
                      {material.notes !== "-" && (!uploadedNotes[material.class] || uploadedNotes[material.class].length === 0) && (
                        <span className="text-muted-foreground">-</span>
                      )}
                      {material.notes === "-" && (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {material.assignments !== "-" && (
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                          <div className="flex items-center space-x-1">
                            <Download className="h-3 w-3 text-blue-600" />
                            <span className="text-blue-600">{material.assignments}</span>
                          </div>
                        </Button>
                      )}
                      {material.assignments === "-" && (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {material.mcq !== "-" && (
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0 cursor-pointer hover:bg-orange-50"
                          onClick={() => setIsMCQTestOpen(true)}
                        >
                          <div className="flex items-center space-x-1">
                            <MCQIcon className="h-3 w-3 text-orange-600" />
                            <span className="text-orange-600">{material.mcq}</span>
                          </div>
                        </Button>
                      )}
                      {material.mcq === "-" && (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {material.qb !== "-" && (
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                          <div className="flex items-center space-x-1">
                            <HelpCircle className="h-3 w-3 text-blue-600" />
                            <span className="text-blue-600">{material.qb}</span>
                          </div>
                        </Button>
                      )}
                      {material.qb === "-" && (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Expandable Slides Viewer - Outside the table */}
      {expandedTopic && uploadedSlides[expandedTopic]?.length > 0 && (
        <Card className="border-green-300 bg-green-50">
          <CardHeader className="bg-green-100 border-b border-green-300">
            <CardTitle className="flex items-center gap-2 text-green-900">
              <Presentation className="h-5 w-5" />
              Uploaded Slides: {expandedTopic}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-6 space-y-4">
            {uploadedSlides[expandedTopic].map((slide) => (
              <div
                key={slide.id}
                className="flex items-center justify-between p-4 bg-white rounded-lg border border-green-200 hover:shadow-lg transition-shadow"
              >
                <div className="flex items-center gap-3 flex-1">
                  <Presentation className="h-6 w-6 text-green-600" />
                  <div className="flex-1">
                    <p className="font-medium text-gray-800">{slide.fileName}</p>
                    <p className="text-sm text-gray-500">
                      Uploaded: {new Date(slide.uploadedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 bg-green-200 text-green-800 rounded-full text-sm font-medium">
                    ✓ In RAG System
                  </span>
                </div>
              </div>
            ))}
            <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-800 flex items-center gap-2">
                <span className="font-bold">ℹ️</span>
                <span>These slides are indexed in the RAG system and will be used to answer your questions!</span>
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Expandable Notes Viewer */}
      {expandedNotesTopic && uploadedNotes[expandedNotesTopic]?.length > 0 && (
        <Card className="border-purple-300 bg-purple-50">
          <CardHeader className="bg-purple-100 border-b border-purple-300">
            <CardTitle className="flex items-center gap-2 text-purple-900">
              <PenTool className="h-5 w-5" />
              Course Notes: {expandedNotesTopic}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-6 space-y-4">
            {uploadedNotes[expandedNotesTopic].map((note) => (
              <div
                key={note.id}
                className="flex items-center justify-between p-4 bg-white rounded-lg border border-purple-200 hover:shadow-lg transition-shadow"
              >
                <div className="flex items-center gap-3 flex-1">
                  <PenTool className="h-6 w-6 text-purple-600" />
                  <div className="flex-1">
                    <p className="font-medium text-gray-800">{note.fileName}</p>
                    <p className="text-sm text-gray-500">
                      Uploaded: {new Date(note.uploadedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 bg-purple-200 text-purple-800 rounded-full text-sm font-medium">
                    ✓ In RAG System
                  </span>
                </div>
              </div>
            ))}
            <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-800 flex items-center gap-2">
                <span className="font-bold">ℹ️</span>
                <span>These notes are indexed in the RAG system and will be used to answer your questions!</span>
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Slides Viewer Dialog */}
      {selectedSlideTopic && (
        <SlidesViewer
          isOpen={slidesViewerOpen}
          onClose={() => setSlidesViewerOpen(false)}
          topic={selectedSlideTopic}
          slides={uploadedSlides[selectedSlideTopic] || []}
          title={`Slides: ${selectedSlideTopic}`}
        />
      )}

      {/* Notes Viewer Dialog */}
      {selectedNoteTopic && (
        <NotesViewer
          isOpen={notesViewerOpen}
          onClose={() => setNotesViewerOpen(false)}
          notes={uploadedNotes[selectedNoteTopic] || []}
          title={`Notes: ${selectedNoteTopic}`}
        />
      )}

      {/* Responsible AI MCQ Test Modal */}
      <ResponsibleAIMCQ
        isOpen={isMCQTestOpen}
        onClose={() => setIsMCQTestOpen(false)}
        onTestComplete={(score, total, answers) => {
          console.log(`Responsible AI Test completed: ${score}/${total}`, answers);
          // Student responses are automatically sent to chatbot for training
        }}
      />
    </div>
  );
}