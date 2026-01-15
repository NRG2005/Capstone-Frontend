"""
Flask API server for chatbot integration
"""
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import os
import json
import asyncio
from graph import create_chatbot_graph
from utils import load_mcq_context, calculate_score
from langchain_core.messages import HumanMessage
import threading
import time

app = Flask(__name__)
CORS(app)

# Global variables to store chatbot state
chatbot_graph = None
mcq_context = None
mcq_data = None
rag_manager = None

def initialize_chatbot():
    """Initialize the chatbot with MCQ data"""
    global chatbot_graph, mcq_context, mcq_data, rag_manager
    
    # Paths to the data files
    mcq_file = "chatbot-main/data/mcq.json"
    transcript_file = "chatbot-main/data/ipcvtranscript.txt"
    textbook_file = "chatbot-main/data/ipcvtb.txt"
    
    try:
        chatbot_graph, mcq_context, mcq_data, rag_manager = create_chatbot_graph(
            mcq_file, transcript_file, textbook_file
        )
        print("✅ Chatbot initialized successfully")
    except Exception as e:
        print(f"❌ Error initializing chatbot: {e}")

@app.route('/api/chatbot/init', methods=['POST'])
def init_chatbot():
    """Initialize chatbot with test results"""
    try:
        data = request.json
        test_answers = data.get('answers', {})
        test_score = data.get('score', {})
        
        # Update MCQ data with student responses
        if mcq_data and 'quiz' in mcq_data:
            for question in mcq_data['quiz']['questions']:
                q_id = question.get('id')
                if q_id in test_answers:
                    question['student_response'] = test_answers[q_id]
        
        return jsonify({
            'status': 'success',
            'message': 'Chatbot initialized with test results'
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
        data = request.json
        message = data.get('message', '')
        thread_id = data.get('thread_id', 'default')
        
        if not chatbot_graph:
            return jsonify({
                'status': 'error',
                'message': 'Chatbot not initialized'
            }), 400
        
        # Create config for this thread
        config = {"configurable": {"thread_id": thread_id}}
        
        # Determine message type
        is_greeting = message.lower() == '__greeting__'
        is_score_eval = message.lower() == '__score_eval__'
        
        # Prepare input state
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
        
        # Get response from chatbot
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
            'thread_id': thread_id
        })
        
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

@app.route('/api/chatbot/stream', methods=['POST'])
def stream_message():
    """Stream chatbot response (for real-time typing effect)"""
    try:
        data = request.json
        message = data.get('message', '')
        thread_id = data.get('thread_id', 'default')
        
        if not chatbot_graph:
            return jsonify({
                'status': 'error',
                'message': 'Chatbot not initialized'
            }), 400
        
        # Create config for this thread
        config = {"configurable": {"thread_id": thread_id}}
        
        # Determine message type
        is_greeting = message.lower() == '__greeting__'
        is_score_eval = message.lower() == '__score_eval__'
        
        # Prepare input state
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
        
        # Get response from chatbot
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
            if len(current_chunk) > 20:  # Send chunks of ~20 characters
                chunks.append(current_chunk.strip())
                current_chunk = ""
        
        if current_chunk.strip():
            chunks.append(current_chunk.strip())
        
        return jsonify({
            'status': 'success',
            'chunks': chunks,
            'thread_id': thread_id
        })
        
    except Exception as e:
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

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'chatbot_initialized': chatbot_graph is not None
    })

if __name__ == '__main__':
    # Initialize chatbot in a separate thread
    init_thread = threading.Thread(target=initialize_chatbot)
    init_thread.start()
    
    # Start Flask server
    app.run(host='0.0.0.0', port=5000, debug=True)
