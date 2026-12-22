import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Clock,
  BookOpen,
  X,
  Volume2,
  VolumeX,
  Settings,
  Maximize,
  Minimize,
  AudioWaveform
} from "lucide-react";

export interface Topic {
  id: number;
  title: string;
  startTime: string;
  endTime: string;
  startSeconds: number;
  endSeconds: number;
}

export interface AudioProfile {
  originalDuration: string;
  cleanedDuration: string;
  voiceType: string;
  pitch: string;
  speakingRate: string;
}

const DEFAULT_TOPICS: Topic[] = [
  {
    id: 1,
    title: "Morphological Processing and Image Denoising",
    startTime: "00:00",
    endTime: "8:04",
    startSeconds: 0,
    endSeconds: 484
  },
  {
    id: 2,
    title: "Homogeneity Criteria for Region Segmentation and Edge Detection Fundamentals",
    startTime: "8:05",
    endTime: "20:30",
    startSeconds: 485,
    endSeconds: 1230
  },
  {
    id: 3,
    title: "Edges, Lines, and Points in Image Processing",
    startTime: "20:31",
    endTime: "27:00",
    startSeconds: 1231,
    endSeconds: 1620
  },
  {
    id: 4,
    title: "Edge Detection using First and Second Order Differencing",
    startTime: "27:01",
    endTime: "33:59",
    startSeconds: 1621,
    endSeconds: 2039
  }
];

interface VideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoSrc?: string;
  topics?: Topic[];
  audioProfile?: AudioProfile;
}

export default function VideoModal({
  isOpen,
  onClose,
  videoSrc = "/output_cleaned_vad.mp4",
  topics = DEFAULT_TOPICS,
  audioProfile,
}: VideoModalProps) {
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTopic, setCurrentTopic] = useState<Topic | null>(null);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Auto-hide controls after 3 seconds
  useEffect(() => {
    if (isPlaying && showControls) {
      const timer = setTimeout(() => setShowControls(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [isPlaying, showControls]);

  // Reset per-video playback state whenever a different video is opened
  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    setCurrentTopic(null);
  }, [videoSrc]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      const time = videoRef.current.currentTime;
      setCurrentTime(time);

      // Find current topic
      const topic = topics.find(t => time >= t.startSeconds && time <= t.endSeconds);
      setCurrentTopic(topic || null);
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
    }
  };

  const handleVolumeChange = (value: number[]) => {
    const newVolume = value[0];
    setVolume(newVolume);
    if (videoRef.current) {
      videoRef.current.volume = newVolume;
    }
    setIsMuted(newVolume === 0);
  };

  const handleMuteToggle = () => {
    if (videoRef.current) {
      if (isMuted) {
        videoRef.current.volume = volume;
        setIsMuted(false);
      } else {
        videoRef.current.volume = 0;
        setIsMuted(true);
      }
    }
  };

  const handleSeek = (value: number[]) => {
    const seekTime = value[0];
    if (videoRef.current) {
      videoRef.current.currentTime = seekTime;
      setCurrentTime(seekTime);
    }
  };

  const handleFullscreenToggle = () => {
    if (videoRef.current) {
      if (!isFullscreen) {
        videoRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        document.exitFullscreen();
        setIsFullscreen(false);
      }
    }
  };

  const handleTopicClick = (topic: Topic) => {
    if (videoRef.current) {
      videoRef.current.currentTime = topic.startSeconds;
      setCurrentTime(topic.startSeconds);
    }
  };

  const handlePlayPause = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handleSkipBack = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.max(0, currentTime - 10);
    }
  };

  const handleSkipForward = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.min(videoRef.current.duration, currentTime + 10);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-[92rem] w-full max-h-[95vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b flex-shrink-0">
          <h2 className="text-xl font-semibold">Lecture Video</h2>
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            className="flex items-center gap-2"
          >
            <X className="h-4 w-4" />
            Close
          </Button>
        </div>

        <div className="overflow-y-auto">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 p-6">
            {/* Video Player */}
            <div className="lg:col-span-2">
              <div className="relative group" onMouseEnter={() => setShowControls(true)} onMouseLeave={() => isPlaying && setShowControls(false)}>
                <video
                  key={videoSrc}
                  ref={videoRef}
                  className="w-full rounded-lg"
                  onTimeUpdate={handleTimeUpdate}
                  onLoadedMetadata={handleLoadedMetadata}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onClick={handlePlayPause}
                >
                  <source src={videoSrc} type="video/mp4" />
                  Your browser does not support the video tag.
                </video>

                {/* Video Controls Overlay */}
                {showControls && (
                  <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4 transition-opacity">
                    {/* Progress Bar */}
                    <div className="mb-3">
                      <Slider
                        value={[currentTime]}
                        max={duration}
                        step={0.1}
                        onValueChange={handleSeek}
                        className="w-full"
                      />
                    </div>

                    {/* Control Buttons */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={handlePlayPause}
                          className="text-white hover:bg-white/20"
                        >
                          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={handleSkipBack}
                          className="text-white hover:bg-white/20"
                        >
                          <SkipBack className="h-4 w-4" />
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={handleSkipForward}
                          className="text-white hover:bg-white/20"
                        >
                          <SkipForward className="h-4 w-4" />
                        </Button>

                        <div className="flex items-center gap-2 ml-4">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleMuteToggle}
                            className="text-white hover:bg-white/20"
                          >
                            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                          </Button>

                          <Slider
                            value={[isMuted ? 0 : volume]}
                            max={1}
                            step={0.1}
                            onValueChange={handleVolumeChange}
                            className="w-20"
                          />
                        </div>

                        <span className="text-white text-sm ml-4">
                          {formatTime(currentTime)} / {formatTime(duration)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={handleFullscreenToggle}
                          className="text-white hover:bg-white/20"
                        >
                          {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Audio Profile */}
              {audioProfile && (
                <div className="bg-gray-50 rounded-lg p-5 border border-border mt-6">
                  <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                    <AudioWaveform className="h-5 w-5" />
                    Lecture Audio Profile
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">Original Duration</p>
                      <p className="text-sm font-medium">{audioProfile.originalDuration}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">Cleaned Duration</p>
                      <p className="text-sm font-medium text-primary">{audioProfile.cleanedDuration}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">Voice Type</p>
                      <p className="text-sm font-medium">{audioProfile.voiceType}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">Pitch</p>
                      <p className="text-sm font-medium">{audioProfile.pitch}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">Speaking Rate</p>
                      <p className="text-sm font-medium">{audioProfile.speakingRate}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Topics Timeline */}
            <div>
              <div className="bg-gray-50 rounded-lg p-4">
                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  <BookOpen className="h-5 w-5" />
                  Topics Timeline
                </h3>
                {topics.length === 0 ? (
                  <p className="text-sm text-muted-foreground italic">
                    Chapter markers for this lecture are coming soon.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {topics.map((topic) => (
                      <div
                        key={topic.id}
                        className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                          currentTopic?.id === topic.id
                            ? "bg-primary text-white border-primary"
                            : "bg-white hover:bg-accent border-border"
                        }`}
                        onClick={() => handleTopicClick(topic)}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Badge variant="outline" className={`text-xs ${
                              currentTopic?.id === topic.id ? "bg-white text-primary border-white" : ""
                            }`}>
                              {topic.startTime} - {topic.endTime}
                            </Badge>
                            {currentTopic?.id === topic.id && (
                              <Badge variant="secondary" className="text-xs bg-white text-primary">
                                Playing
                              </Badge>
                            )}
                          </div>
                          <h3 className={`text-sm font-medium leading-tight ${
                            currentTopic?.id === topic.id ? "text-white" : ""
                          }`}>
                            {topic.title}
                          </h3>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
