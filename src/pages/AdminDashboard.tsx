import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  Upload, 
  FileVideo, 
  FileText, 
  FileImage, 
  Play,
  CheckCircle,
  Clock,
  BookOpen,
  HelpCircle
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAdmin } from "@/contexts/AdminContext";
import { useCourse } from "@/contexts/CourseContext";

export default function AdminDashboard() {
  const { adminState, setUploadedVideo, setGeneratedContent } = useAdmin();
  const { uploadSlides, uploadNotes, uploadVideo, uploadMCQ } = useCourse();
  const [isProcessing, setIsProcessing] = useState(false);
  const navigate = useNavigate();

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

      {/* Video Upload Section */}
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
