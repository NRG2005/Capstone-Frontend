#!/bin/bash

# Enhanced startup script for the University Portal with Latest Chatbot Data

echo "🚀 Starting University Portal with Enhanced Chatbot"
echo "================================================="
echo "📚 Using latest data from chatbot-main 2"
echo "⚡ Enhanced explanations and context awareness"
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
echo "📦 Installing Python dependencies..."
source chatbot_env/bin/activate
pip install flask flask-cors python-dotenv

# Install Node.js dependencies for React app
echo "📦 Installing Node.js dependencies..."
npm install

# Start Enhanced Flask API server in background
echo "🤖 Starting Enhanced Chatbot API server..."
source chatbot_env/bin/activate && python3 enhanced_simple_api.py &
FLASK_PID=$!

# Wait a moment for Flask to start
sleep 3

# Start React development server
echo "⚛️  Starting React development server..."
npm run dev &
REACT_PID=$!

echo ""
echo "✅ Both servers are starting up with ENHANCED CHATBOT!"
echo ""
echo "🌐 React App: Check terminal output for URL (usually http://localhost:8081)"
echo "🤖 Enhanced Chatbot API: http://localhost:5001"
echo "📚 Using: Enhanced Simple API with chatbot-main 2 data"
echo "⚡ Features: Advanced explanations, context awareness, smart analysis"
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
