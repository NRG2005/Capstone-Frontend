// Enhanced Chatbot Component with Manual Resize and Streaming Text
import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, X, Send, RotateCcw, Maximize2, Minimize2, Move, Square, Mic, MicOff, Volume2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useVoiceCall } from '../hooks/useVoiceCall';
import { API, apiUrl } from '@/config/api';
import { NO_SOURCES, SourcesNote, SourceToggles, type SourceSwitches, type SourceUsed } from './ChatSources';

interface ChatMessage {
  id: string;
  text: string;
  isBot: boolean;
  timestamp: Date;
  isStreaming?: boolean;
  sourcesUsed?: SourceUsed[];
}

interface ChatbotSize {
  width: number;
  height: number;
}

interface ChatbotProps {
  isOpen: boolean;
  onClose: () => void;
  // Passed by the quiz dialog for context; the chatbot reads the saved quiz results from the backend
  // (/api/save-mcq-responses), so these are accepted but not used here.
  testScore?: { correct: number; total: number; percentage: number } | null;
  testAnswers?: Record<number, string>;
}

const CHATBOT_API_URL = apiUrl(API.chat);

export default function Chatbot({ isOpen: externalIsOpen, onClose }: ChatbotProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [chatbotSize, setChatbotSize] = useState<ChatbotSize>({ width: 400, height: 600 });
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      text: "Hello! I'm JAG, your Computer Vision assistant. I can help you understand image processing concepts and analyze your test performance. How can I help you today?",
      isBot: true,
      timestamp: new Date(),
    }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [sources, setSources] = useState<SourceSwitches>(NO_SOURCES);
  const [isLoading, setIsLoading] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingController, setStreamingController] = useState<AbortController | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatbotRef = useRef<HTMLDivElement>(null);
  const voiceBotMessageIdRef = useRef<string | null>(null);

  // Voice agent: push-to-talk per turn. Mic mutes itself the instant your
  // question is sent off, through thinking + speaking, and stays muted until
  // you click again — either to interrupt or to ask the next question. See
  // voice_stream.py / useVoiceCall for the pipeline.
  const {
    isCallActive,
    status: callStatus,
    isSupported: voiceCallSupported,
    startCall,
    endCall,
    interrupt,
  } = useVoiceCall({
    onTranscript: (text) => {
      setMessages(prev => [...prev, {
        id: `voice-user-${Date.now()}`,
        text,
        isBot: false,
        timestamp: new Date(),
      }]);
    },
    onReplyStart: () => {
      const id = `voice-bot-${Date.now()}`;
      voiceBotMessageIdRef.current = id;
      setMessages(prev => [...prev, { id, text: '', isBot: true, timestamp: new Date(), isStreaming: true }]);
    },
    onReplyChunk: (text) => {
      const id = voiceBotMessageIdRef.current;
      if (!id) return;
      setMessages(prev => prev.map(m =>
        m.id === id ? { ...m, text: m.text ? `${m.text} ${text}` : text } : m
      ));
    },
    onReplyDone: (sourcesUsed) => {
      const id = voiceBotMessageIdRef.current;
      if (id) {
        setMessages(prev => prev.map(m => m.id === id ? { ...m, isStreaming: false, sourcesUsed } : m));
      }
      voiceBotMessageIdRef.current = null;
    },
    onInterrupted: () => {
      const id = voiceBotMessageIdRef.current;
      if (id) {
        setMessages(prev => prev.map(m => m.id === id ? { ...m, isStreaming: false } : m));
      }
      voiceBotMessageIdRef.current = null;
    },
    onError: (message) => {
      setMessages(prev => [...prev, {
        id: `voice-error-${Date.now()}`,
        text: `⚠️ ${message}`,
        isBot: true,
        timestamp: new Date(),
      }]);
    },
  }, sources);

  // Check connection status
  useEffect(() => {
    checkConnection();
  }, []);

  // Auto-scroll to bottom (only if user is near bottom)
  useEffect(() => {
    if (!isStreaming) {
      scrollToBottom();
    }
  }, [messages, isStreaming]);

  // The widget stays mounted (just hidden) when closed, so a live call's mic/WS
  // must be torn down explicitly on close and on unmount.
  useEffect(() => {
    if (!externalIsOpen && isCallActive) {
      endCall();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalIsOpen]);

  useEffect(() => {
    return () => endCall();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkConnection = async () => {
    try {
      const response = await fetch(apiUrl('/api/health'));
      setIsConnected(response.ok);
    } catch (error) {
      setIsConnected(false);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Modern thinking animation component
  const ThinkingAnimation = () => (
    <div className="flex items-center gap-2 px-4 py-3 bg-muted text-muted-foreground rounded-2xl max-w-[200px]">
      <div className="flex items-center gap-1">
        <div className="w-2 h-2 bg-primary/60 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
        <div className="w-2 h-2 bg-primary/60 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
        <div className="w-2 h-2 bg-primary/60 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
      </div>
      <span className="text-xs font-medium ml-2 animate-pulse">JAG is thinking...</span>
    </div>
  );

  // Enhanced streaming text effect with abort control
  const streamText = async (text: string, messageId: string) => {
    const words = text.split(' ');
    let currentText = '';
    
    setIsStreaming(true);
    setIsLoading(false); // Stop thinking animation when streaming starts
    
    // Create abort controller for this streaming session
    const controller = new AbortController();
    setStreamingController(controller);
    
    try {
      for (let i = 0; i < words.length; i++) {
        // Check if streaming was aborted
        if (controller.signal.aborted) {
          break;
        }
        
        currentText += (i === 0 ? '' : ' ') + words[i];
        
        setMessages(prev => prev.map(msg => 
          msg.id === messageId 
            ? { ...msg, text: currentText, isStreaming: i < words.length - 1 }
            : msg
        ));
        
        // Delay between words
        await new Promise(resolve => setTimeout(resolve, 80));
      }
    } catch (error) {
      // Handle abortion
      console.log('Streaming aborted by user');
    } finally {
      // Finalize the message
      setMessages(prev => prev.map(msg => 
        msg.id === messageId 
          ? { ...msg, text: currentText, isStreaming: false }
          : msg
      ));
      setIsStreaming(false);
      setStreamingController(null);
    }
  };
  
  // Stop streaming function
  const stopStreaming = () => {
    if (streamingController) {
      streamingController.abort();
    }
  };

  const handleSendMessage = async (overrideText?: string) => {
    const messageText = overrideText ?? inputValue;
    if (!messageText.trim() || isLoading || isStreaming || isCallActive) return;

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      text: messageText,
      isBot: false,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    const originalMessage = messageText;
    setInputValue('');
    setIsLoading(true);

    try {
      const response = await fetch(`${CHATBOT_API_URL}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: originalMessage,
          sources,
        }),
      });

      const data = await response.json();
      
      if (response.ok && data.response) {
        // Add bot message and stream the response
        const botMessageId = Date.now().toString();
        const botMessage: ChatMessage = {
          id: botMessageId,
          text: '',
          isBot: true,
          timestamp: new Date(),
          isStreaming: true,
          sourcesUsed: data.sources_used,
        };
        setMessages(prev => [...prev, botMessage]);
        
        // Stream the response text (this will set isLoading to false)
        await streamText(data.response, botMessageId);
      } else {
        throw new Error(data.error || 'Failed to get response');
      }
    } catch (error) {
      // Add error message
      const errorMessage: ChatMessage = {
        id: Date.now().toString(),
        text: 'Sorry, I encountered an error. Please try again.',
        isBot: true,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isLoading && !isStreaming) {
        handleSendMessage();
      }
    }
    // Allow Escape to stop streaming
    if (e.key === 'Escape' && isStreaming) {
      stopStreaming();
    }
  };

  const clearChat = () => {
    // Also drop the server-side conversation memory, so the next answer starts clean.
    fetch(`${CHATBOT_API_URL}/reset-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: 'default' }),
    }).catch(() => {});
    setMessages([
      {
        id: '1',
        text: "Hello! I'm JAG, your Computer Vision assistant. How can I help you today?",
        isBot: true,
        timestamp: new Date(),
      }
    ]);
  };

  // Resize functionality
  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
    
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = chatbotSize.width;
    const startHeight = chatbotSize.height;
    
    const handleMouseMove = (e: MouseEvent) => {
      const newWidth = Math.max(350, startWidth + (startX - e.clientX));
      const newHeight = Math.max(450, startHeight + (startY - e.clientY));
      
      setChatbotSize({
        width: Math.min(900, newWidth),
        height: Math.min(800, newHeight)
      });
    };
    
    const handleMouseUp = () => {
      setIsResizing(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const toggleExpanded = () => {
    if (isExpanded) {
      setChatbotSize({ width: 400, height: 600 });
    } else {
      setChatbotSize({ width: 650, height: 750 });
    }
    setIsExpanded(!isExpanded);
  };

  if (!externalIsOpen) {
    return null;
  }

  return (
    <div
      ref={chatbotRef}
      className={`fixed bottom-6 right-6 bg-white rounded-lg shadow-2xl border border-border z-50 flex flex-col ${isResizing ? 'select-none' : ''}`}
      style={{
        width: `${chatbotSize.width}px`,
        height: `${chatbotSize.height}px`,
        resize: 'none'
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border bg-primary text-primary-foreground rounded-t-lg">
        <div className="flex items-center gap-3">
          <MessageSquare size={20} />
          <div>
            <h3 className="font-semibold">JAG Assistant</h3>
            <span className={`text-xs ${isConnected ? 'text-green-200' : 'text-red-200'}`}>
              {isConnected ? '● Connected' : '● Disconnected'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleExpanded}
            className="hover:bg-primary/80 p-1 rounded transition-colors"
            title={isExpanded ? "Minimize" : "Maximize"}
          >
            {isExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
          <button
            onClick={clearChat}
            className="hover:bg-primary/80 p-1 rounded transition-colors"
            title="Clear chat"
          >
            <RotateCcw size={16} />
          </button>
          <button
            onClick={onClose}
            className="hover:bg-primary/80 p-1 rounded transition-colors"
            title="Close chat"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div 
        className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4"
      >
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${message.isBot ? 'justify-start' : 'justify-end'}`}
          >
            <div
              className={`max-w-[85%] px-4 py-3 rounded-2xl break-words ${
                message.isBot
                  ? 'bg-muted text-muted-foreground'
                  : 'bg-primary text-primary-foreground'
              }`}
            >
              {message.isBot ? (
                <div className="text-sm leading-relaxed [&>*+*]:mt-2 [&_a]:underline [&_a]:break-all [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_blockquote]:border-l-2 [&_blockquote]:border-primary/30 [&_blockquote]:pl-2 [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:px-1.5 [&_th]:border [&_th]:px-1.5">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {message.isStreaming ? `${message.text} ▋` : message.text}
                  </ReactMarkdown>
                </div>
              ) : (
                <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.text}</p>
              )}
              {!message.isStreaming && message.sourcesUsed && <SourcesNote used={message.sourcesUsed} />}
            </div>
          </div>
        ))}
        
        {/* Show thinking animation ONLY when loading (before streaming starts) */}
        {isLoading && !isStreaming && (
          <div className="flex justify-start">
            <ThinkingAnimation />
          </div>
        )}
        
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-4 border-t border-border">
        <SourceToggles value={sources} onChange={setSources} />
        <div className="flex gap-2 items-end">
          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder={isCallActive ? 'Voice call in progress...' : 'Ask me about computer vision or use voice input...'}
            className="flex-1 resize-none border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent min-h-[40px] max-h-[100px] disabled:opacity-50"
            rows={1}
            disabled={isLoading || isStreaming || isCallActive}
          />

          {/* Voice call button - push-to-talk per turn (see useVoiceCall) */}
          {voiceCallSupported && (
            <button
              onClick={() => {
                if (!isCallActive) {
                  startCall();
                } else if (callStatus === 'listening') {
                  endCall();
                } else {
                  interrupt();
                }
              }}
              className={`p-2 rounded-lg transition-all duration-200 flex items-center justify-center min-w-[40px] ${
                callStatus === 'listening'
                  ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse shadow-lg'
                  : isCallActive
                  ? 'bg-blue-100 hover:bg-blue-200 text-blue-700'
                  : 'bg-gray-100 hover:bg-gray-200 text-gray-600 hover:shadow-md'
              }`}
              title={
                !isCallActive
                  ? 'Start voice call'
                  : callStatus === 'listening'
                  ? 'End voice call'
                  : callStatus === 'ready'
                  ? 'Click to ask another question'
                  : 'Click to interrupt'
              }
              disabled={isLoading || isStreaming || callStatus === 'connecting'}
            >
              {callStatus === 'listening' ? <MicOff size={16} /> : <Mic size={16} />}
            </button>
          )}

          {/* Modern Send/Stop Button - transforms like ChatGPT */}
          {(isLoading || isStreaming) ? (
            // Stop Button (when thinking or streaming)
            <button
              onClick={stopStreaming}
              className="bg-red-500 hover:bg-red-600 text-white p-2 rounded-lg transition-all duration-200 flex items-center justify-center min-w-[40px]"
              title="Stop generation (Esc)"
            >
              <Square size={16} fill="currentColor" />
            </button>
          ) : (
            // Send Button (when idle)
            <button
              onClick={() => handleSendMessage()}
              disabled={!inputValue.trim() || isCallActive}
              className="bg-primary text-primary-foreground p-2 rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 flex items-center justify-center min-w-[40px]"
              title="Send message (Enter)"
            >
              <Send size={16} />
            </button>
          )}
        </div>

        {/* Live voice-call status */}
        {isCallActive && (
          <div className="mt-3 text-xs bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="flex items-center gap-2 text-blue-600 mb-2">
              <Volume2 size={12} />
              <span className="font-medium">
                {callStatus === 'connecting' && 'Connecting...'}
                {callStatus === 'listening' && "Listening — just start talking"}
                {callStatus === 'thinking' && 'Thinking... (click mic to cancel)'}
                {callStatus === 'speaking' && 'Speaking... (click mic to interrupt)'}
                {callStatus === 'ready' && 'Click the mic to ask another question'}
                {callStatus === 'error' && 'Connection issue'}
              </span>
            </div>

            {/* Voice Visualization */}
            <div className="flex items-center justify-center gap-1">
              <div className="w-1 h-3 bg-blue-500 rounded animate-pulse" style={{animationDelay: '0ms'}}></div>
              <div className="w-1 h-5 bg-blue-500 rounded animate-pulse" style={{animationDelay: '100ms'}}></div>
              <div className="w-1 h-7 bg-blue-500 rounded animate-pulse" style={{animationDelay: '200ms'}}></div>
              <div className="w-1 h-5 bg-blue-500 rounded animate-pulse" style={{animationDelay: '300ms'}}></div>
              <div className="w-1 h-3 bg-blue-500 rounded animate-pulse" style={{animationDelay: '400ms'}}></div>
            </div>
          </div>
        )}
      </div>

      {/* Resize Handle */}
      <div
        onMouseDown={startResize}
        className="absolute top-0 left-0 w-5 h-5 cursor-nw-resize opacity-0 hover:opacity-100 transition-opacity bg-primary/20 rounded-br-lg"
        title="Drag to resize"
      >
        <Move size={14} className="text-primary/80 m-0.5" />
      </div>
      
      {/* Resize indicator when hovering */}
      <div className="absolute top-1 left-1 w-3 h-3 border-l-2 border-t-2 border-primary/40 rounded-tl-lg opacity-30"></div>
    </div>
  );
}
