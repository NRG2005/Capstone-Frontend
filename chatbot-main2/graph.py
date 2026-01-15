"""
LangGraph workflow configuration with conditional RAG support.
Note: RAGManager is kept out of graph state (to avoid serialization issues).
"""

from typing import TypedDict, Annotated, Sequence
from langchain_core.messages import BaseMessage, HumanMessage, AIMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_tavily import TavilySearch
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver
import operator
import os
import re
from utils import load_mcq_context, get_question_by_number
from rag_utils import RAGManager

# Module-level RAGManager (NOT in state)
rag_manager: RAGManager | None = None

# ==================== STATE DEFINITION ====================
class AgentState(TypedDict):
    messages: Annotated[Sequence[BaseMessage], operator.add]
    mcq_context: str
    mcq_data: dict
    score_info: dict
    needs_search: bool
    is_greeting: bool
    is_score_eval: bool
    use_transcript: bool
    use_textbook: bool
    rag_context: str
    enhanced_query: str
    rag_quality_info: str  # NEW: stores quality indicators for developer

MAX_HISTORY_MESSAGES = 20

# ==================== PROMPT TEMPLATES ====================
def get_system_prompt(state: AgentState, search_context: str = "") -> str:
    """Generate appropriate system prompt based on active sources."""
    use_tr = state.get("use_transcript", False)
    use_tb = state.get("use_textbook", False)
    use_ws = state.get("needs_search", False)
    rag_context = state.get("rag_context", "")
    mcq_context = state["mcq_context"]
    
    # Count active sources
    source_count = sum([use_tr, use_tb, use_ws])
    
    # Base instruction
    base = "You are JAG, a friendly and knowledgeable educational assistant.\n\n"
    base += mcq_context + "\n\n"
    
    # No sources - default chatbot
    if source_count == 0:
        return base + """Your role:
1. Help students understand their mistakes in a supportive, encouraging way
2. Explain concepts clearly with examples when needed
3. Reference specific question numbers when students ask about them
4. Be concise but thorough - aim for clarity over length
5. Use a conversational, friendly tone

Remember: You're here to help them learn, not just give answers!"""
    
    # Single source prompts
    if source_count == 1:
        if use_tr:
            return base + rag_context + """

**Using Lecture Transcript**

Your role:
1. Ground your explanations firmly in the lecture content provided above
2. Quote or paraphrase specific sections from the transcript when relevant
3. Use phrases like "As mentioned in the lecture..." or "The instructor explained that..."
4. Connect the student's question directly to what was taught in class
5. If the transcript doesn't cover the topic fully, acknowledge this and provide general guidance

Keep your tone educational and reference the lecture material explicitly."""

        elif use_tb:
            return base + rag_context + """

**Using Textbook Content**

Your role:
1. Base your explanations on the textbook excerpts provided above
2. Reference specific textbook sections when explaining concepts
3. Use phrases like "According to the textbook..." or "The text explains that..."
4. Maintain an academic tone while remaining approachable
5. If the textbook excerpts don't fully address the question, note this and provide supplementary explanation

Focus on textbook-based learning and cite the material clearly."""

        elif use_ws:
            return base + search_context + """

**Using Web Search Results**

Your role:
1. Synthesize information from the web search results provided above
2. Present multiple perspectives if the sources differ
3. Cite sources by mentioning "According to [source name]..." when relevant
4. Maintain critical thinking - note if sources conflict or if information seems incomplete
5. At the end of your response, list the sources you referenced with their URLs

Provide a well-researched answer based on current web information."""

    # Two source combinations
    if source_count == 2:
        if use_tr and use_tb:
            return base + rag_context + """

**Using Lecture Transcript + Textbook**

Your role:
1. Integrate information from both the lecture and textbook
2. Show how the lecture reinforces or expands on textbook concepts
3. Use phrases like "The lecture covered..." and "The textbook explains..."
4. Highlight connections between what was taught and what's in the text
5. If they differ, explain both perspectives

Provide a comprehensive academic answer drawing from both sources."""

        elif use_tr and use_ws:
            return base + rag_context + search_context + """

**Using Lecture Transcript + Web Search**

Your role:
1. Start with the lecture material as the foundation
2. Supplement with web sources for additional context or current information
3. Clearly distinguish between "what we learned in class" and "additional information from research"
4. Use the web sources to provide examples or updates beyond the lecture
5. List web sources at the end of your response

Blend classroom learning with broader research."""

        elif use_tb and use_ws:
            return base + rag_context + search_context + """

**Using Textbook + Web Search**

Your role:
1. Ground your answer in textbook fundamentals
2. Use web sources to provide practical examples, updates, or alternative explanations
3. Show how online resources complement the textbook material
4. Note any differences between textbook theory and current practice
5. List web sources at the end of your response

Combine academic rigor with current information."""

    # All three sources
    if source_count == 3:
        return base + rag_context + search_context + """

**Using All Sources: Lecture + Textbook + Web Search**

Your role:
1. Create a comprehensive answer integrating all three sources
2. Start with core concepts from lecture/textbook, then expand with web information
3. Show the progression: "In class we learned... The textbook details... Current research shows..."
4. Highlight consensus across sources and note any interesting differences
5. Provide a well-rounded educational response
6. List web sources at the end of your response

Give the student a complete picture using all available information."""

    return base  # fallback

# ==================== GRAPH NODES ====================
def analyze_query(state: AgentState) -> AgentState:
    """Analyze query and extract actual question text for better RAG retrieval."""
    if state.get("is_greeting") or state.get("is_score_eval"):
        return {
            **state, 
            "needs_search": False, 
            "use_transcript": False, 
            "use_textbook": False, 
            "rag_context": "", 
            "enhanced_query": "",
            "rag_quality_info": ""
        }

    last_message = state["messages"][-1].content
    use_transcript = "/tr" in last_message.lower()
    use_textbook = "/tb" in last_message.lower()
    needs_search = "/ws" in last_message.lower()

    # Remove commands from message
    clean = last_message.replace("/tr", "").replace("/tb", "").replace("/ws", "").strip()
    
    # ENHANCEMENT: Extract actual question text if user mentions question number
    enhanced_query = clean
    question_match = re.search(r"question\s+(\d+)", clean.lower())
    if question_match:
        q_num = int(question_match.group(1))
        q_data = get_question_by_number(state["mcq_data"], q_num)
        if q_data:
            # Use the actual question text for RAG search instead of "question N"
            actual_question = q_data.get('question', '')
            # Combine user's query intent with actual question
            enhanced_query = f"{clean} {actual_question}"
    
    updated_messages = list(state["messages"][:-1]) + [HumanMessage(content=clean)]
    return {
        **state, 
        "messages": updated_messages, 
        "needs_search": needs_search, 
        "use_transcript": use_transcript, 
        "use_textbook": use_textbook, 
        "rag_context": "",
        "enhanced_query": enhanced_query,
        "rag_quality_info": ""
    }


def truncate_history(state: AgentState) -> AgentState:
    messages = list(state.get("messages", []))
    if len(messages) <= MAX_HISTORY_MESSAGES:
        return state
    return {**state, "messages": messages[-MAX_HISTORY_MESSAGES:]}


def retrieve_rag_context(state: AgentState) -> AgentState:
    """Retrieve RAG context with adaptive k and quality indicators."""
    global rag_manager
    use_transcript = state.get("use_transcript", False)
    use_textbook = state.get("use_textbook", False)
    needs_search = state.get("needs_search", False)
    
    # Calculate source count for adaptive k
    source_count = sum([use_transcript, use_textbook, needs_search])
    
    # Adaptive k: more sources = fewer chunks per source
    if source_count == 1:
        k = 5
    elif source_count == 2:
        k = 3
    else:  # 3 sources
        k = 2
    
    rag_context = ""
    quality_info = ""
    
    if (use_transcript or use_textbook) and rag_manager:
        # Use enhanced query (with actual question text) instead of raw query
        query = state.get("enhanced_query", state["messages"][-1].content)
        rag_context, quality_metrics = rag_manager.format_rag_context_with_quality(
            query,
            k=k,
            use_transcript=use_transcript,
            use_textbook=use_textbook,
        )
        if quality_metrics:
            rag_manager.log_similarity_metrics(query, quality_metrics)
        quality_parts = []
        if quality_metrics.get("transcript"):
            tr_metrics = quality_metrics["transcript"]
            quality_parts.append(
                f"📊 Transcript: {tr_metrics['count']} chunks, avg: {tr_metrics['avg_relevance']:.1f}% ({tr_metrics['avg_label']}), "
                f"best: {tr_metrics['best_relevance']:.1f}% ({tr_metrics['best_label']})"
            )
        if quality_metrics.get("textbook"):
            tb_metrics = quality_metrics["textbook"]
            quality_parts.append(
                f"📊 Textbook: {tb_metrics['count']} chunks, avg: {tb_metrics['avg_relevance']:.1f}% ({tb_metrics['avg_label']}), "
                f"best: {tb_metrics['best_relevance']:.1f}% ({tb_metrics['best_label']})"
            )
        warnings = []
        if quality_metrics.get("transcript") and quality_metrics["transcript"]["avg_relevance"] < 50:
            warnings.append("⚠️ Low transcript relevance - content may not be directly related")
        if quality_metrics.get("textbook") and quality_metrics["textbook"]["avg_relevance"] < 50:
            warnings.append("⚠️ Low textbook relevance - content may not be directly related")
        quality_info = "\n".join(filter(None, [*quality_parts, *warnings]))
    return {**state, "rag_context": rag_context, "rag_quality_info": quality_info}


def chatbot_response(state: AgentState) -> AgentState:
    """Generate chatbot response using LLM with source-specific prompts."""
    llm = ChatGoogleGenerativeAI(model="gemini-1.5-flash", temperature=0.7)

    # Log quality info for developer
    if state.get("rag_quality_info"):
        print(f"\n[DEBUG RAG Quality]\n{state['rag_quality_info']}\n", flush=True)

    # PRIORITIZE score evaluation
    if state.get("is_score_eval"):
        score = state.get("score_info", {})
        correct = score.get("correct", 0)
        total = score.get("total", 0)
        percentage = score.get("percentage", 0)

        if percentage >= 80:
            performance = "Excellent work! 🌟"
            comment = "You have a strong grasp of the material."
        elif percentage >= 60:
            performance = "Good effort! 📚"
            comment = "You're on the right track, but there's room for improvement."
        else:
            performance = "Keep practicing! 💪"
            comment = "Don't worry, we'll work through the concepts together."

        rag_tip = ""
        if rag_manager and (rag_manager.transcript_store or rag_manager.textbook_store):
            rag_tip = "\n\n💡 Tip: Use `/tr` to reference the lecture transcript, `/tb` for the textbook, or `/ws` for web search!"

        eval_msg = f"""📊 **Your Quiz Performance**

**Score: {correct}/{total} ({percentage:.1f}%)**

{performance} {comment}

Let me know which questions you'd like to review, or ask me about any concepts you found difficult. I'm here to help you learn!{rag_tip}"""
        return {**state, "messages": [AIMessage(content=eval_msg)]}

    # Greeting
    if state.get("is_greeting"):
        rag_info = ""
        if rag_manager and (rag_manager.transcript_store or rag_manager.textbook_store):
            available = []
            if rag_manager.transcript_store:
                available.append("lecture transcript (`/tr`)")
            if rag_manager.textbook_store:
                available.append("textbook (`/tb`)")
            rag_info = "\n- Access " + " and ".join(available) + " by adding the command to your question."

        greeting_msg = f"""Hi! I'm JAG 👋

I'm here to help you understand your quiz results and clarify any concepts you found challenging. 

You can:
- Ask me about any specific question by its number (e.g., "Explain question 3")
- Ask for clarification on concepts{rag_info}
- Use `/ws` to force a web search
- Request more details about any topic

What would you like to know?"""
        return {**state, "messages": [AIMessage(content=greeting_msg)]}

    # Regular response with enhanced context
    last_message_content = state["messages"][-1].content
    question_match = re.search(r"question\s+(\d+)", last_message_content.lower())
    enhanced_context = state["mcq_context"]
    if question_match:
        q_num = int(question_match.group(1))
        q_data = get_question_by_number(state["mcq_data"], q_num)
        if q_data:
            enhanced_context += f"\n\n=== FOCUS: Question {q_num} ===\n"
            enhanced_context += f"Question: {q_data.get('question')}\n"
            enhanced_context += f"Student answered: {q_data.get('student_response')}\n"
            enhanced_context += f"Correct answer: {q_data.get('correct_response')}\n"

    system_prompt = get_system_prompt(state)
    messages = [SystemMessage(content=system_prompt)] + list(state["messages"])
    
    content_parts: list[str] = []
    for chunk in llm.stream(messages):
        if getattr(chunk, "content", None):
            content_parts.append(chunk.content)
    final = AIMessage(content="".join(content_parts))
    return {**state, "messages": [final]}


def search_and_respond(state: AgentState) -> AgentState:
    """Use Tavily search with adaptive result count and enhanced query."""
    llm = ChatGoogleGenerativeAI(model="gemini-1.5-flash", temperature=0.7)
    
    # Log quality info for developer
    if state.get("rag_quality_info"):
        print(f"\n[DEBUG RAG Quality]\n{state['rag_quality_info']}\n", flush=True)
    
    # Calculate source count
    use_tr = state.get("use_transcript", False)
    use_tb = state.get("use_textbook", False)
    source_count = sum([use_tr, use_tb, True])  # True for web search itself
    
    # Adaptive max_results
    if source_count == 1:
        max_results = 5
    elif source_count == 2:
        max_results = 3
    else:
        max_results = 2
    
    search_tool = TavilySearch(max_results=max_results)
    
    # FIX: Use enhanced query (with actual question text) for web search
    query = state.get("enhanced_query", state["messages"][-1].content)
    print(f"\n[DEBUG Web Search] Query: {query}\n", flush=True)
    
    search_results = search_tool.invoke(query)

    # Normalize tavily response
    results_list = []
    summary = ""
    if isinstance(search_results, dict):
        results_list = search_results.get("results") or search_results.get("data") or []
        summary = search_results.get("answer") or search_results.get("summary") or ""
    elif isinstance(search_results, list):
        results_list = search_results
    else:
        results_list = [search_results]

    search_context = "\n\n=== Web Search Results ===\n"
    if summary:
        search_context += f"\nSummary: {summary}\n"
    
    sources_for_citation = []
    for item in results_list[:max_results]:
        if isinstance(item, dict):
            text = item.get("content") or item.get("snippet") or item.get("text") or item.get("title") or ""
            url = item.get("url") or item.get("link") or item.get("source") or ""
            title = item.get("title") or ""
        else:
            text = str(item)
            url = ""
            title = ""
        
        if text:
            search_context += f"\n- {text.strip()}\n"
            if url:
                sources_for_citation.append({"title": title, "url": url})
                search_context += f"  Source: {url}\n"

    system_prompt = get_system_prompt(state, search_context=search_context)
    messages = [SystemMessage(content=system_prompt)] + list(state["messages"])
    
    content_parts: list[str] = []
    for chunk in llm.stream(messages):
        if getattr(chunk, "content", None):
            content_parts.append(chunk.content)
    
    final = AIMessage(content="".join(content_parts))
    return {**state, "messages": [final]}


def route_after_analyze(state: AgentState) -> str:
    """Route to RAG retrieval or directly to response/search."""
    if state.get("use_transcript") or state.get("use_textbook"):
        return "retrieve_rag"
    return "search" if state.get("needs_search", False) else "respond"


def route_after_rag(state: AgentState) -> str:
    """Route to search or respond after RAG retrieval."""
    return "search" if state.get("needs_search", False) else "respond"


# ==================== BUILD GRAPH ====================
def create_chatbot_graph(mcq_file_path: str, transcript_path: str = None, textbook_path: str = None):
    """Create and return the LangGraph chatbot with conditional RAG support."""
    global rag_manager
    mcq_context, mcq_data = load_mcq_context(mcq_file_path)

    # Initialize rag_manager and load stores
    rag_manager = RAGManager()
    if transcript_path and os.path.exists(transcript_path):
        rag_manager.load_transcript(transcript_path)
    if textbook_path and os.path.exists(textbook_path):
        rag_manager.load_textbook(textbook_path)

    # Build workflow
    workflow = StateGraph(AgentState)
    workflow.add_node("truncate_history", truncate_history)
    workflow.add_node("analyze", analyze_query)
    workflow.add_node("retrieve_rag", retrieve_rag_context)
    workflow.add_node("respond", chatbot_response)
    workflow.add_node("search", search_and_respond)

    workflow.set_entry_point("truncate_history")
    workflow.add_edge("truncate_history", "analyze")
    workflow.add_conditional_edges(
        "analyze",
        route_after_analyze,
        {"retrieve_rag": "retrieve_rag", "respond": "respond", "search": "search"},
    )
    workflow.add_conditional_edges("retrieve_rag", route_after_rag, {"respond": "respond", "search": "search"})
    workflow.add_edge("respond", END)
    workflow.add_edge("search", END)

    memory = MemorySaver()
    graph = workflow.compile(checkpointer=memory)
    return graph, mcq_context, mcq_data, rag_manager


# ==================== VISUALIZATION ====================
def visualize_graph(graph):
    """Display the graph structure"""
    try:
        from IPython.display import Image, display
        display(Image(graph.get_graph().draw_mermaid_png()))
    except Exception:
        print("\n=== CHATBOT WORKFLOW (Mermaid Diagram) ===")
        print(graph.get_graph().draw_mermaid())
        print("\n💡 To visualize: Copy the mermaid code above to https://mermaid.live\n")