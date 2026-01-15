#!/bin/bash

# Advanced startup script for the University Portal with Latest Chatbot (chatbot-main 2)

echo "🚀 Starting University Portal with Advanced Chatbot (Latest Version)"
echo "================================================================"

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
echo "📦 Installing Python dependencies for advanced chatbot API..."
source chatbot_env/bin/activate

# Install basic Flask dependencies first
pip install flask flask-cors python-dotenv

# Try to install advanced dependencies from requirements.txt
echo "📚 Installing advanced chatbot dependencies..."
if [ -f "chatbot-main 2/requirements.txt" ]; then
    pip install -r "chatbot-main 2/requirements.txt"
    echo "✅ Advanced dependencies installed"
else
    echo "⚠️  Advanced requirements not found, installing basic dependencies..."
    pip install langchain langchain-core langchain-community
fi

# Install Node.js dependencies for React app
echo "📦 Installing Node.js dependencies for React app..."
npm install

# Start Advanced Flask API server in background
echo "🤖 Starting Advanced Chatbot API server (Latest Version)..."
source chatbot_env/bin/activate && python3 advanced_chatbot_api.py &
FLASK_PID=$!

# Wait a moment for Flask to start
sleep 5

# Start React development server
echo "⚛️  Starting React development server..."
npm run dev &
REACT_PID=$!

echo ""
echo "✅ Both servers are starting up with ADVANCED CHATBOT!"
echo ""
echo "🌐 React App: http://localhost:8081 (or check terminal output)"
echo "🤖 Advanced Chatbot API: http://localhost:5001"
echo "📚 Using: chatbot-main 2 (Latest Version with LangGraph + RAG)"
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
