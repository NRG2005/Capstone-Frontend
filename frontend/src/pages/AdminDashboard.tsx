import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  Upload, 
  FileVideo, 
  FileText, 
  FileImage, 
  Play,
  CheckCircle,
  Clock,
  BookOpen,
  HelpCircle,
  AlertCircle
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAdmin } from "@/contexts/AdminContext";
import { useCourse } from "@/contexts/CourseContext";
import { useRAGUpload } from "@/contexts/RAGUploadContext";

const COURSES = [
  { id: 'image_processing', name: 'Image Processing and Computer Vision' },
  { id: 'responsible_ai', name: 'Responsible AI - Robustness and Distribution Shifts' }
];

const RESPONSIBLE_AI_TOPICS = [
  'AI capabilities, AI risks, X-risks',
  'Robustness',
  'RLHF, AI Alignment',
  'Machine & Graph, Unlearning',
  'Bias',
  'Interpretability',
  'Privacy in ML',
  'Fairness in Machine Learning - Overview',
  'Adversarial Machine Learning & LLM Vulnerabilities',
  'Text to Image Attacks',
  'Multimodal Attacks',
  'Adversarial attacks on complex systems',
  'Causes',
  'Defenses',
  'AI Governance'
];

export default function AdminDashboard() {
  const { adminState, setUploadedVideo, setGeneratedContent } = useAdmin();
  const { uploadSlides, uploadNotes, uploadVideo, uploadMCQ } = useCourse();
  const { uploadDocument, isUploading, uploads, getUploadsByCoursAndType } = useRAGUpload();
  const [isProcessing, setIsProcessing] = useState(false);
  const navigate = useNavigate();

  // RAG Upload states
  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedDocType, setSelectedDocType] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  // Get allowed file types based on doc type
  const getAllowedFileTypes = () => {
    switch(selectedDocType) {
      case 'transcript':
        return '.pdf,.docx,.txt';
      case 'textbook':
        return '.pdf,.docx,.txt';
      case 'slides':
        return '.pptx,.pdf';
      case 'notes':
        return '.pdf,.docx';
      default:
        return '.pdf,.docx,.txt,.pptx';
    }
  };

  const getFileTypeLabel = () => {
    switch(selectedDocType) {
      case 'transcript':
        return 'PDF, DOCX, or TXT';
      case 'textbook':
        return 'PDF, DOCX, or TXT';
      case 'slides':
        return 'PowerPoint (PPTX) or PDF';
      case 'notes':
        return 'PDF or DOCX';
      default:
        return 'PDF, DOCX, TXT, or PPTX';
    }
  };

  const handleVideoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && file.type === "video/mp4") {
      setUploadedVideo(file, file.name);
    }
  };

  const handleGenerateTranscript = () => {
    setIsProcessing(true);
    setTimeout(() => {
      setGeneratedContent({ transcript: true });
      setIsProcessing(false);
    }, 2000);
  };

  const handleGenerateTopics = () => {
    setIsProcessing(true);
    setTimeout(() => {
      setGeneratedContent({ topics: true });
      setIsProcessing(false);
    }, 2000);
  };

  const handleGenerateSlides = () => {
    setIsProcessing(true);
    setTimeout(() => {
      setGeneratedContent({ slides: true });
      setIsProcessing(false);
    }, 2000);
  };

  const handleGenerateNotes = () => {
    setIsProcessing(true);
    setTimeout(() => {
      setGeneratedContent({ notes: true });
      setIsProcessing(false);
    }, 2000);
  };

  const handleGenerateMCQ = () => {
    setIsProcessing(true);
    setTimeout(() => {
      setGeneratedContent({ mcq: true });
      setIsProcessing(false);
    }, 2000);
  };

  const handleUploadSlides = () => {
    uploadSlides();
    alert("Slides uploaded to Fundamentals section of Unit 1!");
  };

  const handleUploadNotes = () => {
    uploadNotes();
    alert("Notes uploaded to Fundamentals section of Unit 1!");
  };

  const handleUploadCourseVideo = () => {
    uploadVideo();
    alert("Video uploaded to Live Videos section of Unit 1!");
  };

  const handleUploadMCQ = () => {
    uploadMCQ();
    alert("MCQ uploaded to MCQ section of Unit 1!");
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-primary">Admin Dashboard</h1>
      </div>

      {/* RAG Document Upload Section */}
      <Card className="border-blue-200 bg-blue-50">
        <CardHeader className="bg-blue-100 border-b border-blue-200">
          <CardTitle className="flex items-center gap-2 text-blue-900">
            <Upload className="h-5 w-5" />
            Upload Documents to RAG System
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 pt-6">
          {/* Course Selection */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="course-select" className="font-medium">Select Course</Label>
              <Select value={selectedCourse} onValueChange={setSelectedCourse}>
                <SelectTrigger id="course-select" className="bg-white">
                  <SelectValue placeholder="Choose a course..." />
                </SelectTrigger>
                <SelectContent>
                  {COURSES.map(course => (
                    <SelectItem key={course.id} value={course.id}>
                      {course.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Document Type Selection */}
            <div className="space-y-2">
              <Label htmlFor="doctype-select" className="font-medium">Document Type</Label>
              <Select value={selectedDocType} onValueChange={setSelectedDocType}>
                <SelectTrigger id="doctype-select" className="bg-white">
                  <SelectValue placeholder="Choose document type..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="transcript">Lecture Transcript</SelectItem>
                  <SelectItem value="textbook">Textbook</SelectItem>
                  <SelectItem value="slides">Slides/Presentation</SelectItem>
                  <SelectItem value="notes">Course Notes</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Topic Selection for Responsible AI Slides and Notes */}
          {selectedCourse === 'responsible_ai' && (selectedDocType === 'slides' || selectedDocType === 'notes') && (
            <div className="space-y-2">
              <Label htmlFor="topic-select" className="font-medium">Select Topic</Label>
              <Select value={selectedTopic} onValueChange={setSelectedTopic}>
                <SelectTrigger id="topic-select" className="bg-white">
                  <SelectValue placeholder="Choose topic..." />
                </SelectTrigger>
                <SelectContent>
                  {RESPONSIBLE_AI_TOPICS.map(topic => (
                    <SelectItem key={topic} value={topic}>
                      {topic}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* File Upload */}
          {selectedCourse && selectedDocType && (
            <div className="space-y-2">
              <Label htmlFor="file-input" className="font-medium">Upload File</Label>
              <div className="flex items-center gap-4">
                <Input
                  id="file-input"
                  type="file"
                  accept={getAllowedFileTypes()}
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="flex-1 bg-white"
                />
                {uploadFile && (
                  <div className="flex items-center gap-2 text-green-600 text-sm font-medium">
                    <CheckCircle className="h-4 w-4" />
                    {uploadFile.name}
                  </div>
                )}
              </div>
              <p className="text-xs text-gray-600">Supported: {getFileTypeLabel()}</p>
            </div>
          )}

          {/* Upload Button */}
          {selectedCourse && selectedDocType && uploadFile && (
            <div className="flex gap-2">
              <Button
                onClick={async () => {
                  const course = COURSES.find(c => c.id === selectedCourse);
                  if (course) {
                    await uploadDocument(
                      uploadFile,
                      selectedCourse,
                      course.name,
                      selectedDocType,
                      selectedTopic || undefined
                    );
                    setUploadFile(null);
                    setSelectedTopic('');
                  }
                }}
                disabled={isUploading}
                className="bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2"
              >
                {isUploading ? (
                  <>
                    <Clock className="h-4 w-4 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    Upload to RAG System
                  </>
                )}
              </Button>
            </div>
          )}

          {/* Upload History */}
          {uploads.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-blue-200">
              <h3 className="font-medium text-sm text-gray-700">Recent Uploads</h3>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {uploads.map(upload => (
                  <div
                    key={upload.id}
                    className={`p-2 rounded text-sm flex items-center justify-between ${
                      upload.status === 'success'
                        ? 'bg-green-100 border border-green-200'
                        : upload.status === 'error'
                        ? 'bg-red-100 border border-red-200'
                        : 'bg-gray-100 border border-gray-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 flex-1">
                      {upload.status === 'success' && <CheckCircle className="h-4 w-4 text-green-600" />}
                      {upload.status === 'error' && <AlertCircle className="h-4 w-4 text-red-600" />}
                      {upload.status === 'uploading' && <Clock className="h-4 w-4 animate-spin text-gray-600" />}
                      <div className="flex-1">
                        <p className="font-medium">{upload.fileName}</p>
                        <p className="text-xs text-gray-600">
                          {upload.courseName} • {upload.docType}
                          {upload.topic && ` • ${upload.topic}`}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileVideo className="h-5 w-5" />
            Video Upload & Processing
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="video-upload">Upload Lecture Video (MP4)</Label>
            <div className="flex items-center gap-4">
              <Input
                id="video-upload"
                type="file"
                accept="video/mp4"
                onChange={handleVideoUpload}
                className="flex-1"
              />
              {adminState.uploadedVideo && (
                <div className="flex items-center gap-2 text-green-600">
                  <CheckCircle className="h-4 w-4" />
                  <span className="text-sm">{adminState.videoName}</span>
                </div>
              )}
            </div>
          </div>

          {adminState.uploadedVideo && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <Button
                  onClick={handleGenerateTranscript}
                  disabled={isProcessing}
                  className="flex items-center gap-2"
                >
                  <FileText className="h-4 w-4" />
                  Generate Transcript
                </Button>
                <Button
                  onClick={handleGenerateTopics}
                  disabled={isProcessing}
                  className="flex items-center gap-2"
                >
                  <BookOpen className="h-4 w-4" />
                  Generate Topics
                </Button>
                <Button
                  onClick={handleGenerateSlides}
                  disabled={isProcessing}
                  className="flex items-center gap-2"
                >
                  <FileImage className="h-4 w-4" />
                  Generate Slides
                </Button>
                <Button
                  onClick={handleGenerateNotes}
                  disabled={isProcessing}
                  className="flex items-center gap-2"
                >
                  <FileText className="h-4 w-4" />
                  Generate Notes
                </Button>
                <Button
                  onClick={handleGenerateMCQ}
                  disabled={isProcessing}
                  className="flex items-center gap-2"
                >
                  <HelpCircle className="h-4 w-4" />
                  Generate MCQ
                </Button>
              </div>

              {isProcessing && (
                <div className="text-center py-4">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
                  <p className="mt-2 text-sm text-muted-foreground">Processing...</p>
                </div>
              )}

              {/* Generated Content Status */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {Object.entries(adminState.generatedContent).map(([key, value]) => (
                  <div
                    key={key}
                    className={`p-3 rounded-lg border ${
                      value ? "bg-green-50 border-green-200" : "bg-gray-50 border-gray-200"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {value ? (
                        <CheckCircle className="h-4 w-4 text-green-600" />
                      ) : (
                        <Clock className="h-4 w-4 text-gray-400" />
                      )}
                      <span className="text-sm font-medium capitalize">
                        {key.replace(/([A-Z])/g, ' $1').trim()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* View Generated Content - Show after transcript and topics */}
      {adminState.generatedContent.transcript && adminState.generatedContent.topics && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Play className="h-5 w-5" />
              View Generated Content
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button
              onClick={() => navigate("/admin/video-player")}
              className="flex items-center gap-2"
            >
              <Play className="h-4 w-4" />
              View Video with Timestamps
            </Button>
          </CardContent>
        </Card>
      )}

      {/* View Slides - Show after slides generation */}
      {adminState.generatedContent.slides && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileImage className="h-5 w-5" />
              View Generated Slides
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button
              onClick={() => window.open("/Image_Segmentation_Final_With_Diagram [Repaired].pdf", "_blank")}
              className="flex items-center gap-2"
            >
              <FileImage className="h-4 w-4" />
              View Slides PDF
            </Button>
          </CardContent>
        </Card>
      )}

      {/* View Notes - Show after notes generation */}
      {adminState.generatedContent.notes && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              View Generated Notes
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button
              onClick={() => window.open("/IPCV_Lecture_Notes_PDF_Transcript.pdf", "_blank")}
              className="flex items-center gap-2"
            >
              <FileText className="h-4 w-4" />
              View Notes PDF
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Content Upload Section - Show only after slides generation */}
      {adminState.generatedContent.slides && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5" />
              Upload to Course
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Button
                onClick={handleUploadSlides}
                disabled={!adminState.generatedContent.slides}
                className="flex items-center gap-2"
              >
                <FileImage className="h-4 w-4" />
                Upload Slides to Course
              </Button>
              <Button
                onClick={handleUploadNotes}
                disabled={!adminState.generatedContent.notes}
                className="flex items-center gap-2"
              >
                <FileText className="h-4 w-4" />
                Upload Notes to Course
              </Button>
              <Button
                onClick={handleUploadCourseVideo}
                disabled={!adminState.uploadedVideo}
                className="flex items-center gap-2"
              >
                <Play className="h-4 w-4" />
                Upload Course Video
              </Button>
              <Button
                onClick={handleUploadMCQ}
                disabled={!adminState.generatedContent.mcq}
                className="flex items-center gap-2"
              >
                <HelpCircle className="h-4 w-4" />
                Upload MCQ to Course
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
