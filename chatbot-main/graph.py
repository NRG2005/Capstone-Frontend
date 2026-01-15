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
from rag_utils import RAGManager  # used to create module-level rag_manager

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

# ==================== GRAPH NODES ====================
def analyze_query(state: AgentState) -> AgentState:
    """Analyze if the query needs RAG retrieval or explicit web search (/ws)."""
    # Skip analysis for greeting and score eval
    if state.get("is_greeting") or state.get("is_score_eval"):
        return {**state, "needs_search": False, "use_transcript": False, "use_textbook": False, "rag_context": ""}

    last_message = state["messages"][-1].content
    use_transcript = "/tr" in last_message.lower()
    use_textbook = "/tb" in last_message.lower()
    needs_search = "/ws" in last_message.lower()

    # remove commands
    clean = last_message.replace("/tr", "").replace("/tb", "").replace("/ws", "").strip()
    updated_messages = list(state["messages"][:-1]) + [HumanMessage(content=clean)]
    return {**state, "messages": updated_messages, "needs_search": needs_search, "use_transcript": use_transcript, "use_textbook": use_textbook, "rag_context": ""}


def retrieve_rag_context(state: AgentState) -> AgentState:
    """Retrieve RAG context if flags present. Uses module-level rag_manager."""
    global rag_manager
    use_transcript = state.get("use_transcript", False)
    use_textbook = state.get("use_textbook", False)
    rag_context = ""
    if (use_transcript or use_textbook) and rag_manager:
        rag_context = rag_manager.format_rag_context(state["messages"][-1].content, k=2, use_transcript=use_transcript, use_textbook=use_textbook)
    return {**state, "rag_context": rag_context}


def chatbot_response(state: AgentState) -> AgentState:
    """Generate chatbot response using LLM (uses system prompt + mcq + rag_context)."""
    llm = ChatGoogleGenerativeAI(model="gemini-2.5-flash", temperature=0.7)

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

        # Tip for RAG usage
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

    # Regular response with MCQ context (and optional rag_context)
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

    rag_context = state.get("rag_context", "")

    system_prompt = f"""You are JAG, a friendly and knowledgeable educational assistant.

{enhanced_context}

{rag_context}

Your role:
1. Help students understand their mistakes in a supportive, encouraging way
2. When lecture or textbook content is provided, use it to give detailed explanations
3. Explain concepts clearly with examples when needed
4. Reference specific question numbers when students ask about them
5. Be concise but thorough - aim for clarity over length
6. Use a conversational, friendly tone

Remember: You're here to help them learn, not just give answers!"""

    messages = [SystemMessage(content=system_prompt)] + list(state["messages"])
    content_parts: list[str] = []
    # streaming
    for chunk in llm.stream(messages):
        if getattr(chunk, "content", None):
            content_parts.append(chunk.content)
    final = AIMessage(content="".join(content_parts))
    return {**state, "messages": [final]}


def search_and_respond(state: AgentState) -> AgentState:
    """Use Tavily search when /ws flag is present (explicit web-search)."""
    llm = ChatGoogleGenerativeAI(model="gemini-2.5-flash", temperature=0.7)
    search_tool = TavilySearch(max_results=3)

    query = state["messages"][-1].content
    search_results = search_tool.invoke(query)

    # normalize tavily shape
    results_list = []
    summary = ""
    if isinstance(search_results, dict):
        results_list = search_results.get("results") or search_results.get("data") or []
        summary = search_results.get("answer") or search_results.get("summary") or ""
    elif isinstance(search_results, list):
        results_list = search_results
    else:
        results_list = [search_results]

    search_context = "\n\n=== Web Search Results (/ws) ===\n"
    if summary:
        search_context += f"\nSummary: {summary}\n"
    for item in results_list[:3]:
        if isinstance(item, dict):
            text = item.get("content") or item.get("snippet") or item.get("text") or item.get("title") or ""
            url = item.get("url") or item.get("link") or item.get("source") or ""
        else:
            text = str(item)
            url = ""
        if text:
            search_context += f"\n- {text.strip()}\n"
        if url:
            search_context += f"  Source: {url}\n"

    rag_context = state.get("rag_context", "")
    system_prompt = f"""You are JAG (Just Ask Genius), a friendly educational assistant.

{state['mcq_context']}

{rag_context}

{search_context}

Use the available context to provide a comprehensive, helpful answer. 
Keep your response conversational and focused on helping the student learn."""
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
    """
    Create and return the LangGraph chatbot with conditional RAG support.

    IMPORTANT: sets module-level rag_manager (so RAGManager is not part of graph state).
    """
    global rag_manager
    mcq_context, mcq_data = load_mcq_context(mcq_file_path)

    # initialize rag_manager and load stores (if provided)
    rag_manager = RAGManager()
    if transcript_path and os.path.exists(transcript_path):
        rag_manager.load_transcript(transcript_path)
    if textbook_path and os.path.exists(textbook_path):
        rag_manager.load_textbook(textbook_path)

    # build workflow
    workflow = StateGraph(AgentState)
    workflow.add_node("analyze", analyze_query)
    workflow.add_node("retrieve_rag", retrieve_rag_context)
    workflow.add_node("respond", chatbot_response)
    workflow.add_node("search", search_and_respond)

    workflow.set_entry_point("analyze")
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
