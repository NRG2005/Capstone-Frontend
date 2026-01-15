"""
Advanced Flask API server using the latest chatbot from chatbot-main 2
"""
from flask import Flask, request, jsonify
from flask_cors import CORS
import os
import json
import sys
import threading
import time
import asyncio
from typing import Dict, Any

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

def initialize_chatbot():
    """Initialize the advanced chatbot from chatbot-main 2"""
    global chatbot_initialized, chatbot_graph, mcq_context, mcq_data, rag_manager
    
    try:
        print("🔄 Initializing advanced chatbot...")
        
        # Import the advanced graph
        from graph import create_chatbot_graph
        from utils import load_mcq_context
        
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
            print(f"⚠️  Transcript file not found: {transcript_file}")
            transcript_file = None
        else:
            print(f"✅ Found transcript file: {transcript_file}")
            
        if not os.path.exists(textbook_file):
            print(f"⚠️  Textbook file not found: {textbook_file}")
            textbook_file = None
        else:
            print(f"✅ Found textbook file: {textbook_file}")
        
        # Create the chatbot graph
        print("🔧 Creating chatbot graph...")
        chatbot_graph, mcq_context, mcq_data, rag_manager = create_chatbot_graph(
            mcq_file, transcript_file, textbook_file
        )
        
        chatbot_initialized = True
        print("✅ Advanced chatbot initialized successfully!")
        return True
        
    except Exception as e:
        print(f"❌ Error initializing advanced chatbot: {e}")
        import traceback
        traceback.print_exc()
        return False

@app.route('/api/chatbot/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'chatbot_initialized': chatbot_initialized,
        'chatbot_type': 'advanced_langgraph' if chatbot_initialized else 'none',
        'rag_available': rag_manager is not None and (
            (rag_manager.transcript_store is not None) or 
            (rag_manager.textbook_store is not None)
        ) if rag_manager else False,
        'mcq_data_loaded': mcq_data is not None
    })

@app.route('/api/chatbot/init', methods=['POST'])
def init_chatbot():
    """Initialize chatbot with test results"""
    global test_results
    try:
        if not chatbot_initialized:
            return jsonify({
                'status': 'error',
                'message': 'Advanced chatbot not initialized yet. Please wait a moment and try again.'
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
            'message': 'Advanced chatbot initialized with test results',
            'test_score': test_score,
            'chatbot_type': 'advanced_langgraph'
        })
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

@app.route('/api/chatbot/message', methods=['POST'])
def send_message():
    """Send a message to the advanced chatbot"""
    try:
        if not chatbot_initialized:
            return jsonify({
                'status': 'error',
                'message': 'Advanced chatbot not initialized yet. Please wait a moment and try again.'
            }), 400
        
        data = request.json
        message = data.get('message', '')
        
        # Generate response using the advanced graph
        response = generate_advanced_response(message)
        
        return jsonify({
            'status': 'success',
            'response': response,
            'chatbot_type': 'advanced_langgraph'
        })
        
    except Exception as e:
        import traceback
        traceback.print_exc()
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
        print(f"Error generating advanced response: {e}")
        import traceback
        traceback.print_exc()
        
        # Fallback to simple response
        return generate_fallback_response(message)

def generate_fallback_response(message):
    """Fallback response generation if advanced chatbot fails"""
    message_lower = message.lower()
    
    if "__greeting__" in message_lower:
        return """Hi! I'm JAG, your AI learning assistant! 👋

I'm here to help you understand image processing concepts and analyze your quiz performance.

You can ask me about:
- Specific questions from your test
- General concepts like segmentation, edge detection, or morphological operations
- Clarification on any topic you found challenging

What would you like to know?"""
    
    elif "__score_eval__" in message_lower:
        if test_results and 'score' in test_results:
            score = test_results['score']
            correct = score.get('correct', 0)
            total = score.get('total', 0)
            percentage = score.get('percentage', 0)
            
            return f"""📊 **Your Quiz Performance**

**Score: {correct}/{total} ({percentage:.1f}%)**

{'🌟 Excellent work!' if percentage >= 80 else '📚 Good effort!' if percentage >= 60 else '💪 Keep practicing!'}

I'm here to help you understand any concepts you found challenging. Feel free to ask about specific questions or topics!"""
        else:
            return "I don't have your test results yet. Please complete a test first!"
    
    elif "question" in message_lower:
        return "I can help explain specific questions from your test. Please specify which question number you'd like me to explain (e.g., 'Explain question 3')."
    
    elif any(term in message_lower for term in ["segmentation", "edge", "detection", "morphological"]):
        return f"I'd be happy to explain {message_lower}! Unfortunately, I'm running in fallback mode right now. The advanced chatbot system will provide much more detailed explanations once it's fully loaded."
    
    else:
        return """I'm currently running in basic mode. The advanced chatbot with RAG capabilities is being initialized.

In the meantime, I can help with:
- Basic concept explanations
- Question-specific help
- General image processing topics

What would you like to know about?"""

if __name__ == '__main__':
    print("🤖 Starting Advanced Chatbot API Server...")
    print("📚 Using chatbot-main 2 (Latest Version)")
    
    # Initialize chatbot in background
    init_thread = threading.Thread(target=initialize_chatbot)
    init_thread.daemon = True
    init_thread.start()
    
    # Start Flask server on port 5001 to avoid conflicts
    print("🌐 Server starting on http://localhost:5001")
    app.run(host='0.0.0.0', port=5001, debug=True, threaded=True)
