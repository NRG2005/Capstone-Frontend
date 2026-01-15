#!/bin/bash

# Working Advanced Startup Script - Tries advanced, falls back to simple

echo "🚀 Starting University Portal with Smart Chatbot"
echo "=============================================="
echo "🧠 Attempting advanced chatbot-main 2 with automatic fallback"
echo ""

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

# Activate virtual environment and install basic dependencies
echo "📦 Installing basic Python dependencies..."
source chatbot_env/bin/activate
pip install flask flask-cors python-dotenv

# Install Node.js dependencies for React app
echo "📦 Installing Node.js dependencies..."
npm install

# Stop any existing processes on port 5000
echo "🛑 Cleaning up existing processes..."
lsof -ti:5000 | head -5 | xargs kill -9 2>/dev/null || true

# Start Working Advanced Flask API server in background
echo "🤖 Starting Smart Chatbot API server..."
echo "   📚 Will attempt advanced chatbot-main 2"
echo "   🔄 Will fallback to enhanced simple if needed"
source chatbot_env/bin/activate && python3 working_advanced_api.py &
FLASK_PID=$!

# Wait a moment for Flask to start
sleep 4

# Start React development server
echo "⚛️  Starting React development server..."
npm run dev &
REACT_PID=$!

echo ""
echo "✅ Both servers are starting up!"
echo ""
echo "🌐 React App: Check terminal output for URL"
echo "🤖 Smart Chatbot API: http://localhost:5000"
echo "🧠 Features: Advanced with RAG + Enhanced fallback"
echo ""
echo "🔍 Check the chatbot API logs above to see if advanced mode loaded"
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
