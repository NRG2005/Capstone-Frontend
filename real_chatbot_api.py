"""
Flask API server that properly integrates the actual chatbot-main code
"""
from flask import Flask, request, jsonify
from flask_cors import CORS
import os
import sys
import json
import threading
import time
import asyncio
from dotenv import load_dotenv

# Add chatbot-main to Python path
sys.path.append(os.path.join(os.path.dirname(__file__), 'chatbot-main'))

# Import the actual chatbot components
from graph import create_chatbot_graph
from utils import load_mcq_context, calculate_score
from langchain_core.messages import HumanMessage

load_dotenv()

app = Flask(__name__)
CORS(app)

# Global variables to store chatbot state
chatbot_graph = None
mcq_context = None
mcq_data = None
rag_manager = None
chatbot_initialized = False
test_results = None

def initialize_chatbot():
    """Initialize the chatbot with actual LangGraph components"""
    global chatbot_graph, mcq_context, mcq_data, rag_manager, chatbot_initialized
    
    try:
        # Paths to the data files
        mcq_file = os.path.join('chatbot-main', 'data', 'mcq.json')
        transcript_file = os.path.join('chatbot-main', 'data', 'ipcvtranscript.txt')
        textbook_file = os.path.join('chatbot-main', 'data', 'ipcvtb.txt')
        
        print("🔄 Initializing chatbot with LangGraph and RAG...")
        
        # Create the actual chatbot graph with RAG
        chatbot_graph, mcq_context, mcq_data, rag_manager = create_chatbot_graph(
            mcq_file, transcript_file, textbook_file
        )
        
        chatbot_initialized = True
        print("✅ Chatbot initialized successfully with LangGraph and RAG")
        print(f"📊 MCQ Context loaded: {len(mcq_context)} characters")
        print(f"📚 RAG Manager: {'Available' if rag_manager else 'Not available'}")
        
    except Exception as e:
        print(f"❌ Error initializing chatbot: {e}")
        chatbot_initialized = False

@app.route('/api/chatbot/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'chatbot_initialized': chatbot_initialized,
        'mcq_data_loaded': mcq_data is not None,
        'rag_manager_available': rag_manager is not None,
        'has_transcript': rag_manager.transcript_store is not None if rag_manager else False,
        'has_textbook': rag_manager.textbook_store is not None if rag_manager else False
    })

@app.route('/api/chatbot/init', methods=['POST'])
def init_chatbot():
    """Initialize chatbot with test results"""
    global test_results
    try:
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
            'rag_available': rag_manager is not None
        })
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

@app.route('/api/chatbot/message', methods=['POST'])
def send_message():
    """Send a message to the actual LangGraph chatbot"""
    try:
        data = request.json
        message = data.get('message', '')
        thread_id = data.get('thread_id', 'main_thread')
        
        if not chatbot_initialized:
            return jsonify({
                'status': 'error',
                'message': 'Chatbot not initialized'
            }), 400
        
        # Create config for this thread
        config = {"configurable": {"thread_id": thread_id}}
        
        # Determine message type
        is_greeting = message.lower() == '__greeting__'
        is_score_eval = message.lower() == '__score_eval__'
        
        # Prepare input state for LangGraph
        input_state = {
            "messages": [HumanMessage(content=message)],
            "mcq_context": mcq_context,
            "mcq_data": mcq_data,
            "score_info": calculate_score(mcq_data) if mcq_data else {},
            "needs_search": False,
            "is_greeting": is_greeting,
            "is_score_eval": is_score_eval,
            "use_transcript": False,
            "use_textbook": False,
            "rag_context": ""
        }
        
        # Get response from actual LangGraph chatbot
        result = chatbot_graph.invoke(input_state, config)
        
        # Extract the last message (bot's response)
        if result and 'messages' in result and result['messages']:
            last_message = result['messages'][-1]
            response_content = last_message.content if hasattr(last_message, 'content') else str(last_message)
        else:
            response_content = "I'm sorry, I couldn't generate a response."
        
        return jsonify({
            'status': 'success',
            'response': response_content,
            'thread_id': thread_id,
            'rag_used': '/tr' in message.lower() or '/tb' in message.lower(),
            'web_search_used': '/ws' in message.lower()
        })
        
    except Exception as e:
        print(f"Error in send_message: {e}")
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

@app.route('/api/chatbot/stream', methods=['POST'])
def stream_message():
    """Stream chatbot response using actual LangGraph streaming"""
    try:
        data = request.json
        message = data.get('message', '')
        thread_id = data.get('thread_id', 'main_thread')
        
        if not chatbot_initialized:
            return jsonify({
                'status': 'error',
                'message': 'Chatbot not initialized'
            }), 400
        
        # Create config for this thread
        config = {"configurable": {"thread_id": thread_id}}
        
        # Determine message type
        is_greeting = message.lower() == '__greeting__'
        is_score_eval = message.lower() == '__score_eval__'
        
        # Prepare input state for LangGraph
        input_state = {
            "messages": [HumanMessage(content=message)],
            "mcq_context": mcq_context,
            "mcq_data": mcq_data,
            "score_info": calculate_score(mcq_data) if mcq_data else {},
            "needs_search": False,
            "is_greeting": is_greeting,
            "is_score_eval": is_score_eval,
            "use_transcript": False,
            "use_textbook": False,
            "rag_context": ""
        }
        
        # Get response from actual LangGraph chatbot
        result = chatbot_graph.invoke(input_state, config)
        
        # Extract the last message (bot's response)
        if result and 'messages' in result and result['messages']:
            last_message = result['messages'][-1]
            response_content = last_message.content if hasattr(last_message, 'content') else str(last_message)
        else:
            response_content = "I'm sorry, I couldn't generate a response."
        
        # Simulate streaming by splitting response into chunks
        words = response_content.split()
        chunks = []
        current_chunk = ""
        
        for word in words:
            current_chunk += word + " "
            if len(current_chunk) > 30:  # Send chunks of ~30 characters
                chunks.append(current_chunk.strip())
                current_chunk = ""
        
        if current_chunk.strip():
            chunks.append(current_chunk.strip())
        
        return jsonify({
            'status': 'success',
            'chunks': chunks,
            'thread_id': thread_id,
            'rag_used': '/tr' in message.lower() or '/tb' in message.lower(),
            'web_search_used': '/ws' in message.lower()
        })
        
    except Exception as e:
        print(f"Error in stream_message: {e}")
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

@app.route('/api/chatbot/score', methods=['GET'])
def get_score():
    """Get current test score"""
    try:
        if mcq_data:
            score_info = calculate_score(mcq_data)
            return jsonify({
                'status': 'success',
                'score': score_info
            })
        else:
            return jsonify({
                'status': 'error',
                'message': 'No MCQ data available'
            }), 400
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

@app.route('/api/chatbot/rag-info', methods=['GET'])
def get_rag_info():
    """Get information about RAG capabilities"""
    try:
        if rag_manager:
            return jsonify({
                'status': 'success',
                'rag_info': {
                    'transcript_available': rag_manager.transcript_store is not None,
                    'textbook_available': rag_manager.textbook_store is not None,
                    'commands': {
                        '/tr': 'Reference lecture transcript',
                        '/tb': 'Reference textbook content',
                        '/ws': 'Force web search'
                    }
                }
            })
        else:
            return jsonify({
                'status': 'error',
                'message': 'RAG manager not available'
            }), 400
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

if __name__ == '__main__':
    print("🤖 Starting Real Chatbot API Server with LangGraph + RAG...")
    
    # Initialize chatbot in background
    init_thread = threading.Thread(target=initialize_chatbot)
    init_thread.start()
    
    # Start Flask server
    print("🌐 Server starting on http://localhost:5000")
    app.run(host='0.0.0.0', port=5000, debug=True)
