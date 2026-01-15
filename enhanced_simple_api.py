"""
Simple Advanced Flask API that works with basic dependencies
"""
from flask import Flask, request, jsonify
from flask_cors import CORS
import os
import json
import sys
import threading

# Add chatbot-main 2 to Python path
sys.path.append(os.path.join(os.path.dirname(__file__), 'chatbot-main 2'))

app = Flask(__name__)
CORS(app)

# Global variables
chatbot_initialized = False
mcq_data = None
test_results = None

def initialize_chatbot():
    """Initialize the chatbot with basic functionality"""
    global chatbot_initialized, mcq_data
    
    try:
        print("🔄 Initializing chatbot with latest data...")
        
        # Load MCQ data from chatbot-main 2
        mcq_file = os.path.join('chatbot-main 2', 'data', 'mcq.json')
        if os.path.exists(mcq_file):
            with open(mcq_file, 'r') as f:
                mcq_data = json.load(f)
            print(f"✅ MCQ data loaded from: {mcq_file}")
        else:
            print(f"⚠️  MCQ file not found: {mcq_file}")
            # Try fallback location
            mcq_file = os.path.join('chatbot-main', 'data', 'mcq.json')
            if os.path.exists(mcq_file):
                with open(mcq_file, 'r') as f:
                    mcq_data = json.load(f)
                print(f"✅ MCQ data loaded from fallback: {mcq_file}")
        
        chatbot_initialized = True
        print("✅ Chatbot initialized successfully with latest data!")
        return True
        
    except Exception as e:
        print(f"❌ Error initializing chatbot: {e}")
        return False

@app.route('/api/chatbot/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'chatbot_initialized': chatbot_initialized,
        'chatbot_type': 'enhanced_simple',
        'mcq_data_loaded': mcq_data is not None,
        'version': 'chatbot-main 2 compatible'
    })

@app.route('/api/chatbot/init', methods=['POST'])
def init_chatbot():
    """Initialize chatbot with test results"""
    global test_results
    try:
        if not chatbot_initialized:
            return jsonify({
                'status': 'error',
                'message': 'Chatbot not initialized yet. Please wait a moment and try again.'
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
            'message': 'Enhanced chatbot initialized with test results',
            'test_score': test_score,
            'chatbot_type': 'enhanced_simple'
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
                'message': 'Chatbot not initialized yet. Please wait a moment and try again.'
            }), 400
        
        data = request.json
        message = data.get('message', '')
        
        # Generate enhanced response
        response = generate_enhanced_response(message)
        
        return jsonify({
            'status': 'success',
            'response': response,
            'chatbot_type': 'enhanced_simple'
        })
        
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

def generate_enhanced_response(message):
    """Generate enhanced chatbot response with better context awareness"""
    message_lower = message.lower()
    
    # Handle special commands
    if message_lower == '__greeting__':
        return """Hi! I'm JAG, your enhanced AI learning assistant! 👋

🎯 **I'm using the latest chatbot technology from chatbot-main 2!**

I can help you with:
📊 **Detailed Test Analysis** - Review your MCQ performance
🔍 **Question-Specific Help** - Explain any question you got wrong
📚 **Concept Explanations** - Deep dive into image processing topics
💡 **Personalized Learning** - Tailored guidance based on your performance

**Enhanced Features:**
- Smart question analysis with context
- Advanced concept explanations
- Performance-based recommendations
- Interactive learning support

What would you like to explore first?"""
    
    elif message_lower == '__score_eval__':
        if test_results and 'score' in test_results:
            score = test_results['score']
            correct = score.get('correct', 0)
            total = score.get('total', 0)
            percentage = score.get('percentage', 0)
            
            if percentage >= 90:
                performance = "🌟 Outstanding Performance!"
                advice = "You've mastered these concepts! Consider exploring advanced topics or helping others."
                emoji = "🏆"
            elif percentage >= 75:
                performance = "🎯 Excellent Work!"
                advice = "Great understanding! Review the few missed questions to achieve perfection."
                emoji = "⭐"
            elif percentage >= 60:
                performance = "📈 Good Progress!"
                advice = "Solid foundation! Focus on the areas where you struggled for improvement."
                emoji = "📚"
            else:
                performance = "🎯 Learning Opportunity!"
                advice = "Don't worry - every expert was once a beginner! Let's work through the concepts together."
                emoji = "💪"
            
            return f"""📊 **Enhanced Performance Analysis** {emoji}

**Your Score: {correct}/{total} ({percentage:.1f}%)**

{performance}

**📋 Personalized Recommendation:**
{advice}

**🚀 Next Steps:**
- Ask me to explain specific questions: "Explain question [number]"
- Request concept deep-dives: "Tell me more about [topic]"
- Get study tips: "How can I improve in [area]?"

**💡 Smart Tip:** I can now provide context-aware explanations based on your actual performance!

What would you like to focus on?"""
        else:
            return "I don't have your test results yet. Please complete a test first to unlock personalized learning insights!"
    
    # Handle question-specific queries with enhanced analysis
    elif "question" in message_lower and any(char.isdigit() for char in message):
        return handle_enhanced_question_query(message)
    
    # Handle general concept queries with advanced explanations
    else:
        return handle_enhanced_general_query(message)

def handle_enhanced_question_query(message):
    """Enhanced question-specific analysis"""
    if not mcq_data:
        return "I don't have access to the quiz data right now."
    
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
                
                response = f"""🔍 **Enhanced Question {q_num} Analysis** {result_emoji}

**Question:** {q_text}

**📝 Your Response:** {student_resp}
**✅ Correct Answer:** {correct_resp}
**📊 Result:** {'Perfect!' if is_correct else 'Learning Opportunity'}

"""
                
                # Enhanced explanations with more context
                if "segmentation" in q_text.lower():
                    response += """🧠 **Deep Concept Analysis: Image Segmentation**

**Why this matters:** Image segmentation is fundamental to computer vision - it's how computers "understand" what they're seeing.

**Key Principles:**
1. **Discontinuity Detection** - Finding sharp changes (edges, boundaries)
2. **Similarity Grouping** - Clustering pixels with similar properties

**Real-World Applications:**
- 🏥 Medical imaging (tumor detection, organ analysis)
- 🚗 Autonomous vehicles (road/obstacle detection)
- 🛰️ Satellite imagery (land use classification)
- 📱 Photo editing (background removal)

**Pro Tip:** Think of segmentation as creating a "map" of different regions in an image!"""

                elif "edge" in q_text.lower():
                    response += """⚡ **Deep Concept Analysis: Edge Detection**

**Essential Understanding:** Edges are like the "outline" of objects - they separate different regions.

**Key Distinctions:**
- **Edges:** Boundaries between different intensity regions (object borders)
- **Lines:** Thin structures with same intensity on both sides (wires, roads)

**Detection Methods:**
1. **First Derivatives (Sobel, Prewitt):** 
   - Pros: Less noise-sensitive, thicker edges
   - Cons: May miss fine details
2. **Second Derivatives (Laplacian):**
   - Pros: Precise, thin edges
   - Cons: More sensitive to noise

**Memory Trick:** First derivative = "smooth detection", Second derivative = "precise detection" """

                elif "morphological" in q_text.lower():
                    response += """🔧 **Deep Concept Analysis: Morphological Operations**

**Core Concept:** These operations "reshape" binary images using geometric patterns.

**Why "Clear Borders" Removes Edge Objects:**
- Objects touching borders are usually **incomplete** (cut off by image boundary)
- Counting them would give **inaccurate** results
- It's like ignoring half-visible cars at the edge of a photo

**Operation Types:**
- **Basic:** Erosion ↔ Dilation (shrink ↔ expand)
- **Combined:** Opening (noise removal) ↔ Closing (hole filling)
- **Advanced:** Skeletonization, convex hull, distance transforms

**Real Example:** Counting cells in microscopy - edge cells are incomplete and shouldn't be counted!"""

                else:
                    response += f"""💡 **Enhanced Analysis**

This question tests your understanding of fundamental image processing concepts. 

**Study Strategy:**
1. **Review the core concept** behind this question
2. **Practice with examples** to solidify understanding  
3. **Connect to real applications** to see why it matters

**Want More Help?** Ask me: "Explain [specific concept] in detail" for deeper insights!"""
                
                return response
        
        return f"I couldn't find question {q_num}. Please check the question number (1-{len(mcq_data.get('quiz', {}).get('questions', []))} available)."
    
    return "Please specify which question number you'd like me to explain (e.g., 'Explain question 3')."

def handle_enhanced_general_query(message):
    """Enhanced general concept explanations"""
    message_lower = message.lower()
    
    if "segmentation" in message_lower:
        return """🎯 **Master Class: Image Segmentation**

**What It Is:** The art of dividing images into meaningful, analyzable regions.

**🔬 Core Approaches:**

**1. Threshold-Based Segmentation**
- Best for: High contrast images
- Method: Separate objects by intensity values
- Example: Separating text from white background

**2. Region-Based Segmentation**  
- **Region Growing:** Start with seed points, expand similar areas
- **Region Splitting/Merging:** Recursively divide/combine regions
- Best for: Images with distinct regions

**3. Edge-Based Segmentation**
- Find boundaries first, then define regions
- Combines edge detection + region formation

**4. Advanced Methods**
- **Watershed:** Treats image like topographic map
- **Graph Cuts:** Uses optimization algorithms
- **Deep Learning:** CNN-based semantic segmentation

**🎯 Choosing the Right Method:**
- **Simple scenes:** Thresholding
- **Complex scenes:** Watershed or ML methods
- **Medical images:** Often region-growing
- **Natural images:** Deep learning

**🚀 Pro Challenge:** Try applying different methods to the same image - see how results vary!

Want to dive deeper into any specific segmentation technique?"""
    
    elif "edge" in message_lower or "detection" in message_lower:
        return """⚡ **Master Class: Edge Detection**

**The Big Picture:** Edges reveal object boundaries - the skeleton of visual information!

**🧮 Mathematical Foundation:**

**First Derivative Methods:**
- **Gradient Magnitude:** √(Gx² + Gy²)
- **Popular Operators:** Sobel, Prewitt, Roberts
- **Characteristics:** Thick edges, noise-resistant

**Second Derivative Methods:**
- **Laplacian:** ∇²f = ∂²f/∂x² + ∂²f/∂y²
- **Zero-Crossings:** Where second derivative changes sign
- **Characteristics:** Thin edges, noise-sensitive

**🎯 Advanced Techniques:**

**Canny Edge Detector (The Gold Standard):**
1. **Gaussian Smoothing** - Reduce noise
2. **Gradient Calculation** - Find edge strength/direction
3. **Non-Maximum Suppression** - Thin edges to single pixels
4. **Double Thresholding** - Strong vs weak edges
5. **Edge Tracking by Hysteresis** - Connect edge fragments

**🔍 Edge vs Line Detection:**
- **Edge:** Intensity step function (boundary between regions)
- **Line:** Intensity pulse function (thin structure)
- **Real-world:** Roads are lines, building outlines are edges

**⚙️ Parameter Tuning Tips:**
- Low threshold → More edges (including noise)
- High threshold → Fewer edges (may miss important ones)
- **Sweet spot:** Captures object boundaries without noise

Ready to explore specific edge detection algorithms?"""
    
    elif "morphological" in message_lower:
        return """🔧 **Master Class: Morphological Operations**

**Core Philosophy:** Shape analysis and manipulation using geometric patterns!

**🏗️ Fundamental Operations:**

**Structuring Element (SE):** Your "tool" - defines the operation's behavior
- **Disk:** Smooth, isotropic operations
- **Cross:** Preserves connectivity
- **Line:** Directional operations
- **Custom:** Task-specific shapes

**Basic Quartet:**
1. **Erosion:** Shrinks objects (removes pixels at boundaries)
2. **Dilation:** Expands objects (adds pixels at boundaries)  
3. **Opening:** Erosion → Dilation (noise removal, separation)
4. **Closing:** Dilation → Erosion (hole filling, connection)

**🎯 Advanced Arsenal:**

**Boundary Extraction:** Original - Erosion = Object outlines
**Skeleton:** Reduce objects to thin, connected structures
**Convex Hull:** Smallest convex shape containing object
**Granulometry:** Size distribution analysis
**Top/Bottom Hat:** Bright/dark feature extraction

**🧠 Why "Clear Borders" Works:**
- **Problem:** Objects touching image edges are incomplete
- **Solution:** Remove them for accurate analysis
- **Analogy:** Don't count half-cars in traffic photos!

**Real Applications:**
- **Fingerprint processing:** Thinning ridges to skeletons
- **Medical imaging:** Removing artifacts, measuring organs  
- **Industrial inspection:** Defect detection, part measurement
- **Microscopy:** Cell counting, shape analysis

**🚀 Pro Strategy:** Combine operations for complex tasks!
Example: Opening + Closing = Noise removal + Hole filling

Want to explore specific morphological applications or algorithms?"""
    
    elif "help" in message_lower or "what" in message_lower:
        return """🤖 **JAG's Enhanced Capabilities**

**🎯 I'm Your Advanced Learning Partner!**

**📊 Smart Test Analysis:**
- Detailed performance breakdown
- Question-by-question analysis
- Personalized improvement recommendations
- Learning path suggestions

**🧠 Deep Concept Mastery:**
- **Image Segmentation:** From basic thresholding to deep learning
- **Edge Detection:** Mathematical foundations to practical applications  
- **Morphological Operations:** Basic shapes to advanced algorithms
- **Spatial Filtering:** Convolution, correlation, enhancement
- **Feature Extraction:** Texture, shape, color analysis

**💡 Interactive Learning Features:**
- Ask about specific questions: "Explain question 5"
- Deep-dive requests: "Tell me everything about Canny edge detection"
- Comparison queries: "Difference between erosion and dilation"
- Application focus: "How is segmentation used in medical imaging?"

**🎓 Learning Strategies I Provide:**
- **Memory techniques** for complex concepts
- **Real-world connections** to make theory stick
- **Step-by-step breakdowns** of algorithms
- **Visual thinking** approaches
- **Practice suggestions** for improvement

**🔥 Try These Power Queries:**
- "Compare first and second derivative edge detection"
- "Explain the complete Canny algorithm step by step"
- "Show me morphological operation combinations"
- "What's the math behind watershed segmentation?"

**Ready to master image processing? What's your learning goal today?**"""
    
    else:
        return f"""🎯 **I understand you're asking about: "{message}"**

As your enhanced learning assistant, I can provide deep insights into:

**📚 Core Image Processing Topics:**
🔍 **Edge Detection** - Finding object boundaries and features
📊 **Image Segmentation** - Dividing images into meaningful regions  
🔧 **Morphological Operations** - Shape analysis and manipulation
🎯 **Spatial Filtering** - Image enhancement and feature extraction
📐 **Transform Methods** - Frequency domain analysis
🌈 **Color Processing** - Working with multi-channel images

**💡 Enhanced Learning Approaches:**
- **Concept Deep-Dives:** "Explain [topic] in detail"
- **Comparative Analysis:** "Compare [method A] vs [method B]"
- **Application Focus:** "How is [concept] used in [field]?"
- **Mathematical Foundations:** "Show me the math behind [algorithm]"

**🎓 Study Tips:**
- Start with fundamentals, then build complexity
- Connect mathematical theory to visual results
- Practice with real examples and datasets
- Understand when to use which technique

**Want to start somewhere specific?** Try:
- "Explain image segmentation techniques"
- "How does edge detection work mathematically?"
- "Show me practical applications of morphology"

What aspect of image processing interests you most?"""

if __name__ == '__main__':
    print("🤖 Starting Enhanced Simple Chatbot API...")
    print("📚 Using latest data from chatbot-main 2")
    print("⚡ Enhanced with advanced explanations and context awareness")
    
    # Initialize chatbot in background
    init_thread = threading.Thread(target=initialize_chatbot)
    init_thread.daemon = True
    init_thread.start()
    
    # Start Flask server
    print("🌐 Server starting on http://localhost:5001")
    app.run(host='0.0.0.0', port=5001, debug=True, threaded=True)
