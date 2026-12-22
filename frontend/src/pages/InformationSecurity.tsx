import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import {
  ChevronRight,
  Play,
  FileText,
  PenTool,
  HelpCircle,
  Video,
  Download,
  HelpCircle as MCQIcon
} from "lucide-react";
import NotesViewer from "@/components/NotesViewer";
import SlidesViewer from "@/components/SlidesViewer";
import VideoModal, { AudioProfile } from "@/components/VideoModal";
import MCQTest from "@/components/MCQTest";

const COURSE_CODE = "CS23IS401";

interface ClassRow {
  class: string;
  avSummary: string;
  liveVideos: string;
  slides: string;
  notes: string;
  assignments: string;
  mcq: string;
  qb: string;
  videoSrc?: string;
  audioProfile?: AudioProfile;
}

const courseUnits = [
  { title: "Unit 1", active: true },
];

// Course structure isn't finalized yet — for now, Unit 1 just lists the
// uploaded lecture videos as individual topics.
const courseMaterials: ClassRow[] = [
  {
    class: "Format String",
    avSummary: "-",
    liveVideos: "1",
    slides: "-",
    notes: "-",
    assignments: "-",
    mcq: "-",
    qb: "-",
    videoSrc: "/lecture_cleaned_formatstring2.mp4",
    audioProfile: {
      originalDuration: "64 min",
      cleanedDuration: "35 min",
      voiceType: "Loud",
      pitch: "277.2 Hz",
      speakingRate: "86.3 wpm",
    },
  },
  {
    class: "Buffer Overflow",
    avSummary: "-",
    liveVideos: "1",
    slides: "-",
    notes: "-",
    assignments: "-",
    mcq: "-",
    qb: "-",
    videoSrc: "/lecture_cleaned_bufferoverflow1.mp4",
    audioProfile: {
      originalDuration: "64 min",
      cleanedDuration: "39 min",
      voiceType: "Loud",
      pitch: "244.1 Hz",
      speakingRate: "93.2 wpm",
    },
  },
  {
    class: "Shell Code",
    avSummary: "-",
    liveVideos: "1",
    slides: "-",
    notes: "-",
    assignments: "-",
    mcq: "-",
    qb: "-",
    videoSrc: "/lecture_cleaned_shellcode2.mp4",
    audioProfile: {
      originalDuration: "64 min",
      cleanedDuration: "46 min",
      voiceType: "Loud",
      pitch: "235.8 Hz",
      speakingRate: "106.9 wpm",
    },
  },
];

export default function InformationSecurityCourse({ onBack }: { onBack?: () => void }) {
  const [isNotesViewerOpen, setIsNotesViewerOpen] = useState(false);
  const [isSlidesViewerOpen, setIsSlidesViewerOpen] = useState(false);
  const [activeVideo, setActiveVideo] = useState<ClassRow | null>(null);
  const [isMCQTestOpen, setIsMCQTestOpen] = useState(false);

  return (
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
        <span className="text-foreground">{COURSE_CODE}: Information Security</span>
      </div>

      {/* Course Header */}
      <div className="space-y-4">
        <h1 className="text-3xl font-bold text-primary">
          {COURSE_CODE}: Information Security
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
                      {material.avSummary !== "-" ? (
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                          <div className="flex items-center space-x-1">
                            <Play className="h-3 w-3 text-blue-600" />
                            <span className="text-blue-600">{material.avSummary}</span>
                          </div>
                        </Button>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {material.liveVideos !== "-" ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 cursor-pointer hover:bg-red-50"
                          onClick={() => setActiveVideo(material)}
                        >
                          <div className="flex items-center space-x-1">
                            <Video className="h-3 w-3 text-red-600" />
                            <span className="text-red-600">{material.liveVideos}</span>
                          </div>
                        </Button>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {material.slides !== "-" ? (
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                          <div className="flex items-center space-x-1">
                            <FileText className="h-3 w-3 text-blue-600" />
                            <span className="text-blue-600">{material.slides}</span>
                          </div>
                        </Button>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {material.notes !== "-" ? (
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                          <div className="flex items-center space-x-1">
                            <PenTool className="h-3 w-3 text-blue-600" />
                            <span className="text-blue-600">{material.notes}</span>
                          </div>
                        </Button>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {material.assignments !== "-" ? (
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                          <div className="flex items-center space-x-1">
                            <Download className="h-3 w-3 text-blue-600" />
                            <span className="text-blue-600">{material.assignments}</span>
                          </div>
                        </Button>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {material.mcq !== "-" ? (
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
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {material.qb !== "-" ? (
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                          <div className="flex items-center space-x-1">
                            <HelpCircle className="h-3 w-3 text-blue-600" />
                            <span className="text-blue-600">{material.qb}</span>
                          </div>
                        </Button>
                      ) : (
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
        title="Information Security - Notes"
        notes={[]}
      />

      {/* Slides Viewer Modal */}
      <SlidesViewer
        isOpen={isSlidesViewerOpen}
        onClose={() => setIsSlidesViewerOpen(false)}
        topic="Unit 1"
        title="Information Security - Slides"
        slides={[]}
      />

      {/* Video Modal */}
      <VideoModal
        isOpen={activeVideo !== null}
        onClose={() => setActiveVideo(null)}
        videoSrc={activeVideo?.videoSrc}
        topics={[]}
        audioProfile={activeVideo?.audioProfile}
      />

      {/* MCQ Test Modal */}
      <MCQTest
        isOpen={isMCQTestOpen}
        onClose={() => setIsMCQTestOpen(false)}
        onTestComplete={(score, total, answers) => {
          console.log(`Test completed: ${score}/${total}`, answers);
        }}
      />
    </div>
  );
}
