import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useParams, Link } from "react-router-dom";
import { useState } from "react";
import { 
  ChevronRight, 
  Play, 
  FileText, 
  PenTool, 
  HelpCircle,
  Home,
  Video,
  Download,
  HelpCircle as MCQIcon
} from "lucide-react";
import NotesViewer from "@/components/NotesViewer";
import SlidesViewer from "@/components/SlidesViewer";
import VideoModal from "@/components/VideoModal";
import MCQTest from "@/components/MCQTest";
import { useCourse } from "@/contexts/CourseContext";

export default function CourseDetail() {
  const { courseId } = useParams();
  const { courseContent } = useCourse();
  const [isNotesViewerOpen, setIsNotesViewerOpen] = useState(false);
  const [isSlidesViewerOpen, setIsSlidesViewerOpen] = useState(false);
  const [isVideoViewerOpen, setIsVideoViewerOpen] = useState(false);
  const [isMCQTestOpen, setIsMCQTestOpen] = useState(false);

  const courseUnits = [
    {
      title: "Unit 1: Introduction to Image Processing, Histogram Processing, Spatial Filtering",
      active: true
    },
    {
      title: "Unit 2: Frequency Domain Processing and Image Restoration",
      active: false
    },
    {
      title: "Unit 3: Morphological Image Processing and Image Segmentation", 
      active: false
    },
    {
      title: "Unit 4: Feature Extraction and Object Recognition",
      active: false
    }
  ];

  const courseMaterials = [
    {
      class: "Fundamentals",
      avSummary: "-",
      liveVideos: courseContent.fundamentals.video ? "1" : "-",
      slides: courseContent.fundamentals.slides ? "1" : "-", 
      notes: courseContent.fundamentals.notes ? "1*" : "-",
      assignments: "1*",
      mcq: courseContent.fundamentals.mcq ? "1" : "-",
      qb: "-"
    },
    {
      class: "Point, Line, and Edge Detection",
      avSummary: "-",
      liveVideos: "-",
      slides: "-",
      notes: "-",
      assignments: "-",
      mcq: "-",
      qb: "1"
    },
    {
      class: "Thresholding",
      avSummary: "-",
      liveVideos: "-", 
      slides: "-",
      notes: "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Segmentation by Region Growing and by Region Splitting and Merging",
      avSummary: "-",
      liveVideos: "-",
      slides: "-", 
      notes: "-",
      assignments: "-",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Region Segmentation Using Clustering and Superpixels",
      avSummary: "-",
      liveVideos: "-",
      slides: "-",
      notes: "-",
      assignments: "3",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Region Segmentation Using Graph Cuts",
      avSummary: "-",
      liveVideos: "-", 
      slides: "-",
      notes: "-",
      assignments: "3",
      mcq: "-",
      qb: "-"
    },
    {
      class: "Segmentation Using Morphological Watersheds",
      avSummary: "-", 
      liveVideos: "-",
      slides: "-",
      notes: "-",
      assignments: "4",
      mcq: "-",
      qb: "-"
    },
    {
      class: "The Use of Motion in Segmentation",
      avSummary: "-",
      liveVideos: "-",
      slides: "-", 
      notes: "-",
      assignments: "2",
      mcq: "-",
      qb: "-"
    }
  ];

  return (
    <div className="p-6 space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center space-x-2 text-sm text-muted-foreground">
        <Link to="/courses" className="hover:text-primary">My Courses</Link>
        <ChevronRight className="h-4 w-4" />
        <span className="text-foreground">{courseId}: Image Processing and Computer Vision</span>
      </div>

      {/* Course Header */}
      <div className="space-y-4">
        <h1 className="text-3xl font-bold text-primary">
          {courseId}: Image Processing and Computer Vision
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
                          onClick={() => setIsVideoViewerOpen(true)}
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
                          onClick={() => setIsVideoViewerOpen(true)}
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
                      {material.slides !== "-" && (
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0 cursor-pointer hover:bg-blue-50"
                          onClick={() => setIsSlidesViewerOpen(true)}
                        >
                          <div className="flex items-center space-x-1">
                            <FileText className="h-3 w-3 text-blue-600" />
                            <span className="text-blue-600">{material.slides}</span>
                          </div>
                        </Button>
                      )}
                      {material.slides === "-" && (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {material.notes !== "-" && (
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0 cursor-pointer hover:bg-blue-50"
                          onClick={() => setIsNotesViewerOpen(true)}
                        >
                          <div className="flex items-center space-x-1">
                            <PenTool className="h-3 w-3 text-blue-600" />
                            <span className="text-blue-600">{material.notes}</span>
                          </div>
                        </Button>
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

      {/* Notes Viewer Modal */}
      <NotesViewer
        isOpen={isNotesViewerOpen}
        onClose={() => setIsNotesViewerOpen(false)}
        title="Image Processing and Computer Vision - Lecture Notes"
        notes={[
          {
            id: 'notes-1',
            fileName: 'IPCV_Lecture_Notes_PDF_Transcript.pdf',
            uploadedAt: new Date().toISOString(),
            status: 'success' as const,
          }
        ]}
      />

      {/* Slides Viewer Modal */}
      <SlidesViewer
        isOpen={isSlidesViewerOpen}
        onClose={() => setIsSlidesViewerOpen(false)}
        topic="Image Segmentation"
        title="Image Processing and Computer Vision - Fundamentals Slides"
        slides={[
          {
            id: 'slides-1',
            fileName: 'Image_Segmentation_Final_With_Diagram [Repaired].pdf',
            uploadedAt: new Date().toISOString(),
            status: 'success' as const,
          }
        ]}
      />

      {/* Video Modal */}
      <VideoModal
        isOpen={isVideoViewerOpen}
        onClose={() => setIsVideoViewerOpen(false)}
        videoSrc="/lecture_cleaned_ipcvvad2.mp4"
        audioProfile={{
          originalDuration: "55 min",
          cleanedDuration: "36 min",
          voiceType: "Soft",
          pitch: "181.8 Hz",
          speakingRate: "86.9 wpm",
        }}
      />

      {/* MCQ Test Modal */}
      <MCQTest
        isOpen={isMCQTestOpen}
        onClose={() => setIsMCQTestOpen(false)}
        onTestComplete={(score, total, answers) => {
          console.log(`Test completed: ${score}/${total}`, answers);
          // Here we would typically send the results to the chatbot
        }}
      />
    </div>
  );
}