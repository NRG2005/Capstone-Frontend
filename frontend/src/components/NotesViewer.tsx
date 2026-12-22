import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { X, Download, ZoomIn, ZoomOut, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, useRef, useEffect } from "react";

interface NotesViewerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  notes?: Array<{
    id: string;
    fileName: string;
    uploadedAt: string;
    status: 'success' | 'uploading' | 'error';
  }>;
}

export default function NotesViewer({ isOpen, onClose, title = "Course Notes", notes = [] }: NotesViewerProps) {
  const [zoom, setZoom] = useState(100);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [pdfError, setPdfError] = useState(false);
  const [textContent, setTextContent] = useState<string>('');
  const isPPTX = notes.length > 0 && notes[0].fileName.toLowerCase().endsWith('.pptx');
  const isDOCX = notes.length > 0 && notes[0].fileName.toLowerCase().endsWith('.docx');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<any>(null);

  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev + 25, 200));
  };

  const handleZoomOut = () => {
    setZoom(prev => Math.max(prev - 25, 50));
  };

  // Course files are served by the backend: uploaded documents first, then the files shipped in public/
  const getFileUrl = (fileName: string) => {
    return `/uploads/${encodeURIComponent(fileName)}`;
  };

  const handleDownload = (note: any) => {
    const link = document.createElement('a');
    link.href = getFileUrl(note.fileName);
    link.download = note.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Load and render PDF using pdf.js via CDN
  useEffect(() => {
    if (!isOpen || !notes || notes.length === 0) return;

    const currentNote = notes[0];
    const isPDF = currentNote.fileName.toLowerCase().endsWith('.pdf');
    const isTxt = currentNote.fileName.toLowerCase().endsWith('.txt');

    if (isTxt) {
      // Fetch and display text content
      fetch(getFileUrl(currentNote.fileName))
        .then(res => res.text())
        .then(text => setTextContent(text))
        .catch(err => console.error('Error loading text file:', err));
      return;
    }

    if (!isPDF) return;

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
        const url = getFileUrl(currentNote.fileName);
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
  }, [isOpen, notes]);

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

  if (!notes || notes.length === 0) {
    return null;
  }

  const currentNote = notes[0];
  const isPDF = currentNote.fileName.toLowerCase().endsWith('.pdf');
  const isTxt = currentNote.fileName.toLowerCase().endsWith('.txt');

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-5xl max-h-[90vh] p-0 flex flex-col">
        <DialogHeader className="p-4 border-b sticky top-0 bg-white z-10">
          <div className="flex items-center justify-between w-full">
            <div>
              <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
              <p className="text-xs text-gray-500 mt-1">
                {notes.length} file(s) • {isPDF && totalPages > 0 ? `${totalPages} pages` : 'All indexed in RAG System'}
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
                onClick={() => handleDownload(notes[0])}
              >
                <Download className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Content Viewer */}
        <div className="flex-1 overflow-auto bg-gray-100 p-4 flex justify-center">
          {isPDF && !pdfError && (
            <div className="bg-white shadow-lg rounded-lg p-2">
              <canvas ref={canvasRef} className="max-w-full" />
            </div>
          )}

          {isPDF && pdfError && (
            <div className="flex flex-col items-center justify-center p-8 text-center">
              <p className="text-gray-600 mb-4">Unable to load PDF in viewer</p>
              <div className="space-y-2">
                <Button onClick={() => handleDownload(currentNote)}>
                  <Download className="h-4 w-4 mr-2" />
                  Download PDF
                </Button>
                <p className="text-xs text-gray-500">
                  Or try: <a href={getFileUrl(currentNote.fileName)} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">Open in new tab</a>
                </p>
              </div>
            </div>
          )}

          {isTxt && (
            <div className="w-full max-w-3xl bg-white rounded-lg shadow-lg p-6">
              <pre className="whitespace-pre-wrap font-mono text-sm text-gray-800 overflow-auto" style={{ maxHeight: '70vh' }}>
                {textContent || 'Loading...'}
              </pre>
            </div>
          )}

          {!isPDF && !isTxt && (
            <div className="w-full max-w-3xl">
              {notes.map((note) => (
                <div key={note.id} className="mb-6">
                  <div className="bg-white rounded-lg shadow-lg p-6 text-center">
                    <p className="text-gray-700 font-medium mb-2">📄 {note.fileName}</p>
                    <div className="space-y-3">
                      <a 
                        href={getFileUrl(note.fileName)} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="inline-block px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                      >
                        Open in New Tab
                      </a>
                      <div>
                        <Button variant="outline" onClick={() => handleDownload(note)}>
                          <Download className="h-4 w-4 mr-2" />
                          Download
                        </Button>
                      </div>
                    </div>
                    <p className="text-xs text-blue-600 font-medium mt-3">✓ Content indexed in RAG System</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 border-t bg-white text-center text-xs text-gray-600">
          <p>✓ All files indexed in RAG System • Use navigation to browse pages • Download files to view offline</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
