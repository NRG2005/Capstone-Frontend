"""
Working Advanced Flask API using chatbot-main 2 with fixed dependencies
"""
from flask import Flask, request, jsonify
from flask_cors import CORS
import os
import json
import sys
import threading
import time

# Add chatbot-main 2 to Python path
sys.path.append(os.path.join(os.path.dirname(__file__), 'chatbot-main 2'))

app = Flask(__name__)
CORS(app)

# Global variables
chatbot_initialized = False
chatbot_graph = None
mcq_context = None
mcq_data = None
rag_manager = None
test_results = None
initialization_error = None

def install_required_dependencies():
    """Install the required dependencies for the advanced chatbot"""
    import subprocess
    
    try:
        print("📦 Installing required dependencies...")
        
        # Critical missing packages for RAG
        dependencies = [
            "langchain",
            "langchain-core", 
            "langchain-community",
            "langchain-experimental",  # This was missing!
            "sentence-transformers",   # Required for RAG embeddings
            "faiss-cpu",              # For vector storage
            "langchain-google-genai",
            "google-generativeai",
            "langgraph",
            "tavily-python"           # For web search
        ]
        
        for dep in dependencies:
            try:
                print(f"📦 Installing {dep}...")
                subprocess.check_call([sys.executable, "-m", "pip", "install", dep])
                print(f"✅ Installed {dep}")
            except Exception as e:
                print(f"⚠️  Could not install {dep}: {e}")
        
        return True
    except Exception as e:
        print(f"❌ Error installing dependencies: {e}")
        return False

def initialize_advanced_chatbot():
    """Initialize the advanced chatbot from chatbot-main 2"""
    global chatbot_initialized, chatbot_graph, mcq_context, mcq_data, rag_manager, initialization_error
    
    try:
        print("🔄 Initializing advanced chatbot...")
        
        # Set environment variables first
        env_file = os.path.join('chatbot-main 2', '.env')
        if os.path.exists(env_file):
            print("📝 Loading environment variables...")
            with open(env_file, 'r') as f:
                for line in f:
                    if '=' in line and not line.startswith('#'):
                        key, value = line.strip().split('=', 1)
                        os.environ[key] = value.strip("'\"")
            print("✅ Environment variables loaded")
        
        # Install dependencies first
        if not install_required_dependencies():
            raise Exception("Failed to install required dependencies")
        
        # Try to import the advanced modules
        try:
            from graph import create_chatbot_graph
            from utils import load_mcq_context
        except ImportError as e:
            raise Exception(f"Could not import advanced chatbot modules: {e}")
        
        # Set up file paths
        mcq_file = os.path.join('chatbot-main 2', 'data', 'mcq.json')
        transcript_file = os.path.join('chatbot-main 2', 'data', 'ipcvtranscript.txt')
        textbook_file = os.path.join('chatbot-main 2', 'data', 'ipcvtb.txt')
        
        # Check if files exist
        if not os.path.exists(mcq_file):
            raise FileNotFoundError(f"MCQ file not found: {mcq_file}")
            
        print(f"✅ Found MCQ file: {mcq_file}")
        
        # Check optional files
        if not os.path.exists(transcript_file):
            print(f"⚠️  Transcript file not found, using None")
            transcript_file = None
        else:
            print(f"✅ Found transcript file: {transcript_file}")
            
        if not os.path.exists(textbook_file):
            print(f"⚠️  Textbook file not found, using None")
            textbook_file = None
        else:
            print(f"✅ Found textbook file: {textbook_file}")
        
        # Create the chatbot graph
        print("🔧 Creating advanced chatbot graph...")
        chatbot_graph, mcq_context, mcq_data, rag_manager = create_chatbot_graph(
            mcq_file, transcript_file, textbook_file
        )
        
        chatbot_initialized = True
        print("✅ Advanced chatbot initialized successfully!")
        return True
        
    except Exception as e:
        initialization_error = str(e)
        print(f"❌ Error initializing advanced chatbot: {e}")
        print("🔄 Falling back to simple chatbot...")
        return initialize_simple_fallback()

def initialize_simple_fallback():
    """Fallback to simple chatbot if advanced fails"""
    global chatbot_initialized, mcq_data, initialization_error
    
    try:
        print("🔄 Initializing simple fallback chatbot...")
        
        # Try to load MCQ data from either location
        for folder in ['chatbot-main 2', 'chatbot-main']:
            mcq_file = os.path.join(folder, 'data', 'mcq.json')
            if os.path.exists(mcq_file):
                with open(mcq_file, 'r') as f:
                    mcq_data = json.load(f)
                print(f"✅ MCQ data loaded from: {mcq_file}")
                break
        
        if mcq_data is None:
            raise Exception("Could not load MCQ data from any location")
        
        chatbot_initialized = True
        initialization_error = None
        print("✅ Simple fallback chatbot initialized successfully!")
        return True
        
    except Exception as e:
        initialization_error = f"Both advanced and simple initialization failed: {e}"
        print(f"❌ {initialization_error}")
        return False

@app.route('/api/chatbot/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy' if chatbot_initialized else 'initializing',
        'chatbot_initialized': chatbot_initialized,
        'chatbot_type': 'advanced_langgraph' if chatbot_graph else 'simple_fallback',
        'rag_available': rag_manager is not None,
        'mcq_data_loaded': mcq_data is not None,
        'initialization_error': initialization_error
    })

@app.route('/api/chatbot/init', methods=['POST'])
def init_chatbot():
    """Initialize chatbot with test results"""
    global test_results
    try:
        if not chatbot_initialized:
            return jsonify({
                'status': 'error',
                'message': f'Chatbot not initialized yet. {initialization_error or "Please wait a moment and try again."}'
            }), 400
            
        data = request.json
        test_answers = data.get('answers', {})
        test_score = data.get('score', {})
        
        # Store test results
        test_results = {
            'answers': test_answers,
            'score': test_score
        }
        
        # Update MCQ data with student responses if available
        if mcq_data and 'quiz' in mcq_data:
            for question in mcq_data['quiz']['questions']:
                q_id = question.get('id')
                if q_id in test_answers:
                    question['student_response'] = test_answers[q_id]
        
        return jsonify({
            'status': 'success',
            'message': 'Chatbot initialized with test results',
            'test_score': test_score,
            'chatbot_type': 'advanced_langgraph' if chatbot_graph else 'simple_fallback'
        })
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

@app.route('/api/chatbot/message', methods=['POST'])
def send_message():
    """Send a message to the chatbot"""
    try:
        if not chatbot_initialized:
            return jsonify({
                'status': 'error',
                'message': f'Chatbot not initialized yet. {initialization_error or "Please wait a moment and try again."}'
            }), 400
        
        data = request.json
        message = data.get('message', '')
        
        # Generate response using the appropriate method
        if chatbot_graph:
            response = generate_advanced_response(message)
        else:
            response = generate_simple_response(message)
        
        return jsonify({
            'status': 'success',
            'response': response,
            'chatbot_type': 'advanced_langgraph' if chatbot_graph else 'simple_fallback'
        })
        
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

def generate_advanced_response(message):
    """Generate response using the advanced LangGraph chatbot"""
    try:
        from langchain_core.messages import HumanMessage
        from utils import calculate_score
        
        # Calculate score info
        score_info = calculate_score(mcq_data) if mcq_data else {'correct': 0, 'total': 0, 'percentage': 0}
        
        # Override with actual test results if available
        if test_results and 'score' in test_results:
            score_info = test_results['score']
        
        # Handle special commands
        if message == "__GREETING__":
            config = {"configurable": {"thread_id": "api-greet"}}
            input_state = {
                "messages": [HumanMessage(content="__GREETING__")],
                "mcq_context": mcq_context,
                "mcq_data": mcq_data,
                "score_info": score_info,
                "needs_search": False,
                "is_greeting": True,
                "is_score_eval": False,
                "use_transcript": False,
                "use_textbook": False,
                "rag_context": "",
                "enhanced_query": "",
                "rag_quality_info": ""
            }
        elif message == "__SCORE_EVAL__":
            config = {"configurable": {"thread_id": "api-score"}}
            input_state = {
                "messages": [HumanMessage(content="__SCORE_EVAL__")],
                "mcq_context": mcq_context,
                "mcq_data": mcq_data,
                "score_info": score_info,
                "needs_search": False,
                "is_greeting": False,
                "is_score_eval": True,
                "use_transcript": False,
                "use_textbook": False,
                "rag_context": "",
                "enhanced_query": "",
                "rag_quality_info": ""
            }
        else:
            config = {"configurable": {"thread_id": "api-chat"}}
            input_state = {
                "messages": [HumanMessage(content=message)],
                "mcq_context": mcq_context,
                "mcq_data": mcq_data,
                "score_info": score_info,
                "needs_search": False,
                "is_greeting": False,
                "is_score_eval": False,
                "use_transcript": False,
                "use_textbook": False,
                "rag_context": "",
                "enhanced_query": "",
                "rag_quality_info": ""
            }
        
        # Invoke the graph
        result = chatbot_graph.invoke(input_state, config)
        
        # Extract response
        if result and 'messages' in result and result['messages']:
            return result['messages'][-1].content
        else:
            return "I'm sorry, I couldn't generate a response. Please try again."
            
    except Exception as e:
        print(f"Error in advanced response: {e}")
        # Fallback to simple response
        return generate_simple_response(message)

def generate_simple_response(message):
    """Simple response generation as fallback"""
    message_lower = message.lower()
    
    if "__greeting__" in message_lower:
        return """Hi! I'm JAG, your AI learning assistant! 👋 

🔧 **System Status:** Running in fallback mode with enhanced explanations.

I can help you with:
- 📊 MCQ test analysis and explanations
- 🔍 Image processing concepts (segmentation, edge detection, morphology)
- 💡 Question-specific help and guidance

What would you like to know?"""
    
    elif "__score_eval__" in message_lower:
        if test_results and 'score' in test_results:
            score = test_results['score']
            correct = score.get('correct', 0)
            total = score.get('total', 0)
            percentage = score.get('percentage', 0)
            
            return f"""📊 **Your Quiz Performance**

**Score: {correct}/{total} ({percentage:.1f}%)**

{'🌟 Excellent!' if percentage >= 80 else '📚 Good work!' if percentage >= 60 else '💪 Keep learning!'}

I'm here to help you understand any concepts you found challenging. Feel free to ask about specific questions or topics!"""
        else:
            return "I don't have your test results yet. Please complete a test first!"
    
    elif "question" in message_lower and any(char.isdigit() for char in message):
        # Handle question-specific queries
        import re
        question_match = re.search(r'question\s+(\d+)', message_lower)
        if question_match and mcq_data:
            q_num = int(question_match.group(1))
            for question in mcq_data['quiz']['questions']:
                if question.get('id') == q_num:
                    return f"""**Question {q_num} Analysis**

**Question:** {question.get('question', '')}
**Your Answer:** {question.get('student_response', 'Not answered')}
**Correct Answer:** {question.get('correct_response', '')}

This question tests important image processing concepts. Let me know if you'd like a detailed explanation of the underlying principles!"""
        return "Please specify which question you'd like me to explain."
    
    elif any(term in message_lower for term in ["segmentation", "edge", "detection", "morphological"]):
        return f"""I can help explain {message_lower}! 

While I'm running in fallback mode, I can still provide detailed explanations of image processing concepts. What specific aspect would you like to understand better?"""
    
    else:
        return """I'm here to help with your image processing studies! 

Ask me about:
- Specific test questions: "Explain question 3"
- Concepts: "What is segmentation?" or "How does edge detection work?"
- Any topic you found challenging

What would you like to explore?"""

if __name__ == '__main__':
    print("🚀 Starting Advanced Chatbot API (with fallback)")
    print("📚 Attempting to use chatbot-main 2 (Latest Version)")
    
    # Initialize chatbot in background
    init_thread = threading.Thread(target=initialize_advanced_chatbot)
    init_thread.daemon = True
    init_thread.start()
    
    # Give it a moment to start
    time.sleep(2)
    
    # Start Flask server
    print("🌐 Server starting on http://localhost:5000")
    app.run(host='0.0.0.0', port=5000, debug=True, threaded=True)
