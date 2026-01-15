# University Portal with AI Chatbot Integration

This project integrates a sophisticated AI chatbot (JAG - Just Ask Genius) with a React-based university learning management system. The chatbot uses LangGraph, Google Gemini AI, and RAG (Retrieval-Augmented Generation) to provide intelligent, context-aware responses about image processing concepts.

## 🚀 Quick Start

### Option 1: Automated Startup (Recommended)
```bash
./start.sh
```

### Option 2: Manual Setup

1. **Install Python Dependencies**
```bash
pip3 install -r requirements_api.txt
```

2. **Install Node.js Dependencies**
```bash
npm install
```

3. **Configure API Keys**
Create a `.env` file in the root directory:
```env
GOOGLE_API_KEY=your_google_api_key_here
TAVILY_API_KEY=your_tavily_api_key_here
TYPING_DELAY=0.1
```

4. **Start Flask API Server**
```bash
python3 chatbot_api.py
```

5. **Start React Development Server** (in a new terminal)
```bash
npm run dev
```

## 🎯 Features

### 🤖 AI Chatbot (JAG)
- **Intelligent Analysis**: Analyzes MCQ test results and provides personalized feedback
- **RAG Integration**: Uses lecture transcripts and textbook content for accurate responses
- **Context-Aware**: Understands specific questions and provides detailed explanations
- **Multi-Modal**: Supports transcript (`/tr`), textbook (`/tb`), and web search (`/ws`) commands
- **Real-time Interaction**: Streaming responses with typing indicators

### 📚 MCQ Test System
- **10 Comprehensive Questions**: Covering Easy, Medium, and Hard difficulty levels
- **Interactive Interface**: Professional test-taking experience
- **Immediate Feedback**: Detailed explanations for each question
- **Score Analysis**: Celebratory animations and encouraging messages
- **Retake Functionality**: Students can retake tests to improve

### 🎨 User Interface
- **Persistent Chatbot Icon**: Always-available floating chat button
- **Minimizable Chat**: Full-screen or minimized chat experience
- **Responsive Design**: Works on desktop and mobile devices
- **Professional UI**: Modern design with smooth animations

## 🏗️ Architecture

### Frontend (React + TypeScript)
- **Components**: Modular React components with TypeScript
- **State Management**: React Context for course and admin state
- **UI Framework**: shadcn/ui with Tailwind CSS
- **API Integration**: RESTful API calls to Flask backend

### Backend (Flask + Python)
- **LangGraph**: Workflow orchestration for chatbot logic
- **Google Gemini**: Large language model for responses
- **FAISS**: Vector database for semantic search
- **RAG System**: Retrieval-augmented generation with transcript/textbook
- **Tavily Search**: Web search integration

### Data Flow
1. Student completes MCQ test
2. Test results sent to Flask API
3. Chatbot initializes with test context
4. Student interacts with chatbot
5. Bot analyzes performance and provides personalized help

## 📁 Project Structure

```
CapstoneNew/
├── src/                          # React frontend
│   ├── components/
│   │   ├── MCQTest.tsx          # Interactive MCQ test
│   │   ├── Chatbot.tsx          # AI chatbot interface
│   │   └── ui/                  # shadcn/ui components
│   ├── pages/
│   │   ├── CourseDetail.tsx     # Course materials page
│   │   └── AdminDashboard.tsx   # Admin content management
│   └── contexts/
│       └── CourseContext.tsx    # State management
├── chatbot-main/                # Python chatbot backend
│   ├── graph.py                 # LangGraph workflow
│   ├── utils.py                 # MCQ utilities
│   ├── rag_utils.py            # RAG implementation
│   └── data/                   # Knowledge base
│       ├── mcq.json           # MCQ questions and answers
│       ├── ipcvtranscript.txt # Lecture transcript
│       └── ipcvtb.txt         # Textbook content
├── chatbot_api.py              # Flask API server
├── requirements_api.txt        # Python dependencies
└── start.sh                   # Automated startup script
```

## 🔧 Configuration

### Required API Keys
1. **Google API Key**: Get from [Google AI Studio](https://makersuite.google.com/app/apikey)
2. **Tavily API Key**: Get from [Tavily](https://tavily.com/)

### Environment Variables
```env
GOOGLE_API_KEY=your_google_api_key_here
TAVILY_API_KEY=your_tavily_api_key_here
TYPING_DELAY=0.1
```

## 🎮 Usage

### For Students
1. Navigate to Course Detail page
2. Click the MCQ button (orange icon) in the Fundamentals row
3. Complete the interactive test
4. Receive immediate score feedback with animations
5. Chat with JAG for personalized learning assistance

### For Admins
1. Go to Admin Dashboard
2. Generate MCQ content
3. Upload MCQ to the course
4. Videos upload to Live Videos section (fixed)

### Chatbot Commands
- **General Questions**: "What is image segmentation?"
- **Specific Questions**: "Explain question 3"
- **Transcript Reference**: "What did the professor say about edges? /tr"
- **Textbook Reference**: "Explain morphological operations /tb"
- **Web Search**: "Latest research on deep learning /ws"

## 🚀 Deployment

### Development
```bash
./start.sh
```

### Production
1. Build React app: `npm run build`
2. Deploy Flask API to cloud service
3. Update API_BASE_URL in Chatbot.tsx
4. Configure environment variables

## 🐛 Troubleshooting

### Common Issues
1. **API Connection Failed**: Ensure Flask server is running on port 5000
2. **Chatbot Not Responding**: Check API keys in .env file
3. **MCQ Not Loading**: Verify course content is uploaded
4. **Port Conflicts**: Change ports in chatbot_api.py and vite.config.ts

### Debug Mode
- Flask API: Runs with debug=True by default
- React App: Use browser dev tools for debugging

## 📊 Performance

### Optimizations
- **FAISS Indexing**: Persistent vector stores for fast retrieval
- **Semantic Chunking**: Efficient text processing
- **Streaming Responses**: Real-time user experience
- **Caching**: Reduced API calls for better performance

## 🔒 Security

### Best Practices
- API keys stored in environment variables
- CORS configured for development
- Input validation on both frontend and backend
- Rate limiting for API endpoints

## 📈 Future Enhancements

- [ ] User authentication and profiles
- [ ] Multiple course support
- [ ] Advanced analytics dashboard
- [ ] Mobile app development
- [ ] Voice interaction support
- [ ] Multi-language support

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🙏 Acknowledgments

- LangGraph for workflow orchestration
- Google Gemini for AI capabilities
- shadcn/ui for beautiful components
- FAISS for vector search
- Tavily for web search integration
