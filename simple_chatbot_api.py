"""
Simplified Flask API server for chatbot integration
"""
from flask import Flask, request, jsonify
from flask_cors import CORS
import os
import json
import sys
import threading
import time

# Add chatbot-main to Python path
sys.path.append(os.path.join(os.path.dirname(__file__), 'chatbot-main'))

app = Flask(__name__)
CORS(app)

# Global variables
chatbot_initialized = False
mcq_data = None
test_results = None

def load_mcq_data():
    """Load MCQ data from the chatbot-main folder"""
    global mcq_data
    try:
        mcq_file = os.path.join('chatbot-main', 'data', 'mcq.json')
        with open(mcq_file, 'r') as f:
            mcq_data = json.load(f)
        print("✅ MCQ data loaded successfully")
        return True
    except Exception as e:
        print(f"❌ Error loading MCQ data: {e}")
        return False

def initialize_chatbot():
    """Initialize chatbot components"""
    global chatbot_initialized
    try:
        # Load MCQ data
        if load_mcq_data():
            chatbot_initialized = True
            print("✅ Chatbot initialized successfully")
        else:
            print("❌ Failed to initialize chatbot")
    except Exception as e:
        print(f"❌ Error initializing chatbot: {e}")

@app.route('/api/chatbot/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'chatbot_initialized': chatbot_initialized,
        'mcq_data_loaded': mcq_data is not None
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
            'test_score': test_score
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
        
        if not chatbot_initialized:
            return jsonify({
                'status': 'error',
                'message': 'Chatbot not initialized'
            }), 400
        
        # Generate response based on message type
        response = generate_response(message)
        
        return jsonify({
            'status': 'success',
            'response': response
        })
        
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

def generate_response(message):
    """Generate chatbot response"""
    message_lower = message.lower()
    
    # Handle special commands
    if message_lower == '__greeting__':
        return """Hi! I'm JAG 👋

I'm here to help you understand your quiz results and clarify any concepts you found challenging. 

You can:
- Ask me about any specific question by its number (e.g., "Explain question 3")
- Ask for clarification on concepts
- Request more details about any topic

What would you like to know?"""
    
    elif message_lower == '__score_eval__':
        if test_results and 'score' in test_results:
            score = test_results['score']
            correct = score.get('correct', 0)
            total = score.get('total', 0)
            percentage = score.get('percentage', 0)
            
            if percentage >= 80:
                performance = "Excellent work! 🌟"
                comment = "You have a strong grasp of the material."
            elif percentage >= 60:
                performance = "Good effort! 📚"
                comment = "You're on the right track, but there's room for improvement."
            else:
                performance = "Keep practicing! 💪"
                comment = "Don't worry, we'll work through the concepts together."
            
            return f"""📊 **Your Quiz Performance**

**Score: {correct}/{total} ({percentage:.1f}%)**

{performance} {comment}

Let me know which questions you'd like to review, or ask me about any concepts you found difficult. I'm here to help you learn!"""
        else:
            return "I don't have your test results yet. Please complete a test first!"
    
    # Handle question-specific queries
    elif "question" in message_lower and any(char.isdigit() for char in message):
        return handle_question_query(message)
    
    # Handle general concept queries
    else:
        return handle_general_query(message)

def handle_question_query(message):
    """Handle questions about specific MCQ questions"""
    if not mcq_data:
        return "I don't have access to the quiz data right now."
    
    # Extract question number
    import re
    question_match = re.search(r'question\s+(\d+)', message.lower())
    if question_match:
        q_num = int(question_match.group(1))
        
        # Find the question
        for question in mcq_data['quiz']['questions']:
            if question.get('id') == q_num:
                q_text = question.get('question', '')
                options = question.get('options', {})
                student_resp = question.get('student_response', 'Not answered')
                correct_resp = question.get('correct_response', '')
                
                is_correct = student_resp == correct_resp
                result_emoji = "✅" if is_correct else "❌"
                
                response = f"""**Question {q_num} Analysis** {result_emoji}

**Question:** {q_text}

**Your Answer:** {student_resp}
**Correct Answer:** {correct_resp}

**Result:** {'Correct!' if is_correct else 'Incorrect'}

"""
                
                # Add explanation based on question content
                if "segmentation" in q_text.lower():
                    response += "**Explanation:** Image segmentation is the process of partitioning a digital image into multiple meaningful segments or regions to simplify its analysis. The key principles are discontinuity (detecting abrupt changes) and similarity (grouping similar pixels)."
                elif "edge" in q_text.lower():
                    response += "**Explanation:** Edges separate regions of different intensity, while lines are thin segments with the same intensity on both sides. Edge detection uses derivatives to find these boundaries."
                elif "morphological" in q_text.lower():
                    response += "**Explanation:** Morphological operations like 'clear borders' remove objects touching image edges because they're likely incomplete. This is important for accurate object counting and analysis."
                else:
                    response += "**Explanation:** This question tests your understanding of fundamental image processing concepts. Review the related materials to strengthen your knowledge."
                
                return response
        
        return f"I couldn't find question {q_num}. Please check the question number and try again."
    
    return "Please specify which question number you'd like me to explain (e.g., 'Explain question 3')."

def handle_general_query(message):
    """Handle general concept queries"""
    message_lower = message.lower()
    
    if "segmentation" in message_lower:
        return """**Image Segmentation** 📊

Image segmentation is the process of partitioning a digital image into multiple meaningful segments or regions to simplify its analysis.

**Key Principles:**
- **Discontinuity**: Detecting abrupt changes in intensity (edges, lines, points)
- **Similarity**: Grouping pixels with similar properties (intensity, color, texture)

**Applications:**
- Medical imaging (tumor detection)
- Autonomous vehicles (object detection)
- Quality control in manufacturing
- Satellite image analysis

**Common Algorithms:**
- Thresholding
- Region growing
- Watershed segmentation
- Graph-based methods

Would you like me to explain any specific segmentation technique?"""
    
    elif "edge" in message_lower or "detection" in message_lower:
        return """**Edge Detection** 🔍

Edge detection identifies boundaries between different regions in an image.

**Key Concepts:**
- **Edges**: Boundaries between regions of different intensity
- **Lines**: Thin segments with same intensity on both sides
- **Points**: Isolated pixels with different intensity

**Methods:**
- **First-order derivatives**: Sobel, Prewitt operators
- **Second-order derivatives**: Laplacian operator
- **Zero-crossing**: Detecting sign changes in second derivative

**Characteristics:**
- First-order: Thicker edges, less noise-sensitive
- Second-order: Thinner edges, more noise-sensitive

Would you like me to explain any specific edge detection method?"""
    
    elif "morphological" in message_lower:
        return """**Morphological Operations** 🔧

Morphological operations process binary images using structuring elements.

**Basic Operations:**
- **Erosion**: Shrinks objects, removes small noise
- **Dilation**: Expands objects, fills holes
- **Opening**: Erosion followed by dilation (noise removal)
- **Closing**: Dilation followed by erosion (hole filling)

**Advanced Operations:**
- **Clear borders**: Removes objects touching image edges
- **Majority**: Sets pixel to majority value in neighborhood
- **Skeletonization**: Reduces objects to their skeletons

**Applications:**
- Noise removal
- Object counting
- Shape analysis
- Feature extraction

Would you like me to explain any specific morphological operation?"""
    
    elif "help" in message_lower or "what" in message_lower:
        return """**How I Can Help You** 🤖

I'm JAG, your Image Processing learning assistant! Here's what I can do:

**📊 Test Analysis:**
- Review your MCQ test results
- Explain specific questions you got wrong
- Provide detailed explanations for each answer

**📚 Concept Explanations:**
- Image segmentation principles
- Edge detection methods
- Morphological operations
- And much more!

**💡 Tips for Better Learning:**
- Ask about specific questions: "Explain question 3"
- Request concept explanations: "What is segmentation?"
- Focus on areas where you struggled

**Example Questions:**
- "Explain question 5"
- "What is edge detection?"
- "Help me understand morphological operations"

What would you like to know?"""
    
    else:
        return """I understand you're asking about image processing concepts! 

Here are some topics I can help you with:

🔍 **Edge Detection** - Finding boundaries in images
📊 **Image Segmentation** - Dividing images into meaningful regions  
🔧 **Morphological Operations** - Processing binary images
📐 **Spatial Filtering** - Enhancing image features
🎯 **Feature Extraction** - Identifying important image characteristics

You can also ask me about specific questions from your test by saying "Explain question [number]".

What specific topic would you like to learn more about?"""

if __name__ == '__main__':
    print("🤖 Starting Simplified Chatbot API Server...")
    
    # Initialize chatbot in background
    init_thread = threading.Thread(target=initialize_chatbot)
    init_thread.start()
    
    # Start Flask server
    print("🌐 Server starting on http://localhost:5000")
    app.run(host='0.0.0.0', port=5000, debug=True)
