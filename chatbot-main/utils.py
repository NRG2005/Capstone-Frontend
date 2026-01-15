"""
Utility functions for MCQ chatbot
"""

import json

def load_mcq_context(file_path: str) -> tuple[str, dict]:
    """Load MCQ data from JSON file and format as context"""
    with open(file_path, 'r') as f:
        data = json.load(f)
    
    questions = data.get('quiz', {}).get('questions', [])
    
    context_parts = ["=== MCQ Quiz Analysis Context ===\n"]
    
    for item in questions:
        q_id = item.get('id', 'N/A')
        question = item.get('question', 'N/A')
        options = item.get('options', {})
        student_resp = item.get('student_response', 'N/A')
        correct_resp = item.get('correct_response', 'N/A')
        source = item.get('source', 'N/A')
        
        context_parts.append(f"\n--- Question {q_id} ---")
        context_parts.append(f"Q: {question}")
        context_parts.append(f"Options:")
        for key, value in options.items():
            context_parts.append(f"  {key}: {value}")
        context_parts.append(f"Student's Answer: {student_resp}")
        context_parts.append(f"Correct Answer: {correct_resp}")
        
        is_correct = student_resp == correct_resp
        context_parts.append(f"Result: {'✓ CORRECT' if is_correct else '✗ INCORRECT'}")
        context_parts.append(f"Source: {source}")
    
    return "\n".join(context_parts), data

def calculate_score(mcq_data: dict) -> dict:
    """Calculate student's score from MCQ data"""
    questions = mcq_data.get('quiz', {}).get('questions', [])
    
    correct = 0
    incorrect = 0
    
    for item in questions:
        if item.get('student_response') == item.get('correct_response'):
            correct += 1
        else:
            incorrect += 1
    
    total = len(questions)
    percentage = (correct / total * 100) if total > 0 else 0
    
    return {
        'correct': correct,
        'incorrect': incorrect,
        'total': total,
        'percentage': percentage
    }

def get_question_by_number(mcq_data: dict, question_num: int) -> dict:
    """Get specific question data by question number"""
    questions = mcq_data.get('quiz', {}).get('questions', [])
    
    for q in questions:
        if q.get('id') == question_num:
            return q
    
    return None