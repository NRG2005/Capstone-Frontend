#!/bin/bash

# Startup script for the University Portal with Chatbot Integration

echo "🚀 Starting University Portal with AI Chatbot Integration"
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

# Install Python dependencies for chatbot API
echo "📦 Installing Python dependencies for chatbot API..."
pip3 install -r requirements_api.txt

# Install Node.js dependencies for React app
echo "📦 Installing Node.js dependencies for React app..."
npm install

# Create .env file for chatbot if it doesn't exist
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

# Start Flask API server in background
echo "🤖 Starting Flask API server for chatbot..."
python3 chatbot_api.py &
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
