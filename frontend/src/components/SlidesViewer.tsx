import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { X, Download, ZoomIn, ZoomOut, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, useRef, useEffect } from "react";

interface UploadedSlide {
  id: string;
  fileName: string;
  uploadedAt: string;
  status: 'success' | 'uploading' | 'error';
  topic?: string;
}

interface SlidesViewerProps {
  isOpen: boolean;
  onClose: () => void;
  topic: string;
  slides: UploadedSlide[];
  title?: string;
}

export default function SlidesViewer({ isOpen, onClose, topic, slides, title = "Course Slides" }: SlidesViewerProps) {
  const [zoom, setZoom] = useState(100);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [pdfError, setPdfError] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  if (!slides || slides.length === 0) {
    return null;
  }

  const currentSlide = slides[0];
  const isPDF = currentSlide.fileName.toLowerCase().endsWith('.pdf');
  const isPPTX = currentSlide.fileName.toLowerCase().endsWith('.pptx');
  const isDOCX = currentSlide.fileName.toLowerCase().endsWith('.docx');
  
  // Course files are served by the backend: uploaded documents first, then the files shipped in public/
  const getFileUrl = (fileName: string) => {
    return `/uploads/${encodeURIComponent(fileName)}`;
  };

  const handleDownload = (slide: UploadedSlide) => {
    const link = document.createElement('a');
    link.href = getFileUrl(slide.fileName);
    link.download = slide.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev + 25, 200));
  };

  const handleZoomOut = () => {
    setZoom(prev => Math.max(prev - 25, 50));
  };

  // Load and render PDF using pdf.js via CDN
  useEffect(() => {
    if (!isOpen || !isPDF) return;
    
    setPdfError(false);
    
    const loadPdf = async () => {
      try {
        // Load pdf.js from CDN if not already loaded
        if (!(window as any).pdfjsLib) {
          await new Promise<void>((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
            script.onload = () => {
              (window as any).pdfjsLib.GlobalWorkerOptions.workerSrc = 
                'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
              resolve();
            };
            script.onerror = reject;
            document.head.appendChild(script);
          });
        }

        const pdfjsLib = (window as any).pdfjsLib;
        const url = getFileUrl(currentSlide.fileName);
        const loadingTask = pdfjsLib.getDocument(url);
        const pdf = await loadingTask.promise;
        
        pdfDocRef.current = pdf;
        setTotalPages(pdf.numPages);
        setCurrentPage(1);
        
        renderPage(pdf, 1);
      } catch (error) {
        console.error('Error loading PDF:', error);
        setPdfError(true);
      }
    };

    loadPdf();

    return () => {
      pdfDocRef.current = null;
    };
  }, [isOpen, currentSlide?.fileName]);

  // Re-render when page or zoom changes
  useEffect(() => {
    if (pdfDocRef.current && currentPage > 0) {
      renderPage(pdfDocRef.current, currentPage);
    }
  }, [currentPage, zoom]);

  const renderPage = async (pdf: any, pageNum: number) => {
    try {
      const page = await pdf.getPage(pageNum);
      const scale = zoom / 100;
      const viewport = page.getViewport({ scale: scale * 1.5 });
      
      const canvas = canvasRef.current;
      if (!canvas) return;
      
      const context = canvas.getContext('2d');
      if (!context) return;
      
      canvas.height = viewport.height;
      canvas.width = viewport.width;

      const renderContext = {
        canvasContext: context,
        viewport: viewport,
      };

      await page.render(renderContext).promise;
    } catch (error) {
      console.error('Error rendering page:', error);
    }
  };

  const goToPrevPage = () => {
    if (currentPage > 1) setCurrentPage(prev => prev - 1);
  };

  const goToNextPage = () => {
    if (currentPage < totalPages) setCurrentPage(prev => prev + 1);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-5xl max-h-[90vh] p-0 flex flex-col">
        <DialogHeader className="p-4 border-b sticky top-0 bg-white z-10">
          <div className="flex items-center justify-between w-full">
            <div>
              <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
              <p className="text-xs text-gray-500 mt-1">
                {slides.length} file(s) • {isPDF && totalPages > 0 ? `${totalPages} pages` : 'All indexed in RAG System'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {isPDF && totalPages > 0 && (
                <>
                  <Button 
                    size="sm" 
                    variant="outline" 
                    onClick={goToPrevPage}
                    disabled={currentPage <= 1}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-sm font-medium min-w-16 text-center">
                    {currentPage} / {totalPages}
                  </span>
                  <Button 
                    size="sm" 
                    variant="outline" 
                    onClick={goToNextPage}
                    disabled={currentPage >= totalPages}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </>
              )}
              <Button 
                size="sm" 
                variant="outline" 
                onClick={handleZoomOut}
                disabled={zoom <= 50}
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <span className="text-sm font-medium min-w-12 text-center">{zoom}%</span>
              <Button 
                size="sm" 
                variant="outline" 
                onClick={handleZoomIn}
                disabled={zoom >= 200}
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
              <Button 
                size="sm" 
                variant="outline" 
                onClick={() => handleDownload(slides[0])}
              >
                <Download className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* PDF Viewer */}
        <div ref={containerRef} className="flex-1 overflow-auto bg-gray-100 p-4 flex justify-center">
          {isPDF && !pdfError && (
            <div className="bg-white shadow-lg rounded-lg p-2">
              <canvas ref={canvasRef} className="max-w-full" />
            </div>
          )}

          {isPDF && pdfError && (
            <div className="flex flex-col items-center justify-center p-8 text-center">
              <p className="text-gray-600 mb-4">Unable to load PDF in viewer</p>
              <div className="space-y-2">
                <Button onClick={() => handleDownload(currentSlide)}>
                  <Download className="h-4 w-4 mr-2" />
                  Download PDF
                </Button>
                <p className="text-xs text-gray-500">
                  Or try opening: <a href={getFileUrl(currentSlide.fileName)} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">View in new tab</a>
                </p>
              </div>
            </div>
          )}

          {!isPDF && (
            <div className="w-full max-w-3xl">
              {slides.map((slide) => (
                <div key={slide.id} className="mb-6">
                  <div className="bg-white rounded-lg shadow-lg p-6 text-center">
                    <p className="text-gray-700 font-medium mb-2">📊 {slide.fileName}</p>
                    <div className="space-y-3">
                      <a 
                        href={getFileUrl(slide.fileName)} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="inline-block px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                      >
                        Open in New Tab
                      </a>
                      <div>
                        <Button variant="outline" onClick={() => handleDownload(slide)}>
                          <Download className="h-4 w-4 mr-2" />
                          Download
                        </Button>
                      </div>
                    </div>
                    <p className="text-xs text-purple-600 font-medium mt-3">✓ Content indexed in RAG System</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 border-t bg-white text-center text-xs text-gray-600">
          <p>✓ All files indexed in RAG System • Use navigation to browse pages • Download to save</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
