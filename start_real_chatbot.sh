#!/bin/bash

# Startup script for the Real Chatbot with LangGraph + RAG

echo "🤖 Starting Real Chatbot with LangGraph + RAG"
echo "=============================================="

# Check if Python is installed
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is not installed. Please install Python 3 first."
    exit 1
fi

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js first."
    exit 1
fi

# Create virtual environment if it doesn't exist
if [ ! -d "chatbot_env" ]; then
    echo "📦 Creating Python virtual environment..."
    python3 -m venv chatbot_env
fi

# Activate virtual environment and install dependencies
echo "📦 Installing Python dependencies for real chatbot..."
source chatbot_env/bin/activate
pip install flask flask-cors langchain langchain-core langchain-google-genai langchain-community langchain-text-splitters langchain-experimental langgraph langchain-tavily faiss-cpu python-dotenv sentence-transformers tavily-python

# Install Node.js dependencies for React app
echo "📦 Installing Node.js dependencies for React app..."
npm install

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo "🔧 Creating .env file for chatbot configuration..."
    cat > .env << EOF
# Chatbot Configuration
GOOGLE_API_KEY=your_google_api_key_here
TAVILY_API_KEY=your_tavily_api_key_here
TYPING_DELAY=0.1
EOF
    echo "⚠️  Please update the .env file with your API keys:"
    echo "   - GOOGLE_API_KEY: Get from https://makersuite.google.com/app/apikey"
    echo "   - TAVILY_API_KEY: Get from https://tavily.com/"
    echo ""
fi

# Start Real Flask API server in background
echo "🤖 Starting Real Chatbot API server with LangGraph..."
source chatbot_env/bin/activate && python3 real_chatbot_api.py &
FLASK_PID=$!

# Wait a moment for Flask to start
sleep 5

# Start React development server
echo "⚛️  Starting React development server..."
npm run dev &
REACT_PID=$!

echo ""
echo "✅ Both servers are starting up!"
echo ""
echo "🌐 React App: http://localhost:8080"
echo "🤖 Real Chatbot API: http://localhost:5000"
echo ""
echo "📝 To stop both servers, press Ctrl+C"
echo ""

# Function to cleanup on exit
cleanup() {
    echo ""
    echo "🛑 Shutting down servers..."
    kill $FLASK_PID 2>/dev/null
    kill $REACT_PID 2>/dev/null
    echo "✅ Servers stopped."
    exit 0
}

# Set trap to cleanup on script exit
trap cleanup SIGINT SIGTERM

# Wait for both processes
wait
