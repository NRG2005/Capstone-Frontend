#!/bin/bash

# Simple startup script for the University Portal with Chatbot

echo "🚀 Starting University Portal with Simplified Chatbot"
echo "=================================================="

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
echo "📦 Installing Python dependencies for chatbot API..."
source chatbot_env/bin/activate
pip install flask flask-cors

# Install Node.js dependencies for React app
echo "📦 Installing Node.js dependencies for React app..."
npm install

# Start Flask API server in background
echo "🤖 Starting Simplified Chatbot API server..."
source chatbot_env/bin/activate && python3 simple_chatbot_api.py &
FLASK_PID=$!

# Wait a moment for Flask to start
sleep 3

# Start React development server
echo "⚛️  Starting React development server..."
npm run dev &
REACT_PID=$!

echo ""
echo "✅ Both servers are starting up!"
echo ""
echo "🌐 React App: http://localhost:8080"
echo "🤖 Chatbot API: http://localhost:5000"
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
