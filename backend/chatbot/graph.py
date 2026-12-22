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
import itertools
import operator
import os
import re
from datetime import datetime
from .utils import load_mcq_context, get_question_by_number
from .rag_client import RAGAPIClient

# ==================== MODEL SELECTION ====================
# Primary: Qwen 3.8 27B via Groq — Gemini's free tier is capped at 20
# requests/day, too risky to depend on for a live demo. Gemini is kept only as
# a backup in case Groq itself has an outage.
# Fallback: Gemini 2.5 Flash
GEMINI_MODEL = "gemini-2.5-flash"
GROQ_MODEL = "qwen/qwen3.8-27b"


_key_turn = itertools.count()


def _groq_keys() -> list:
    names = ["GROQ_API_KEY"] + [f"GROQ_API_KEY_{i}" for i in range(1, 11)]
    return list(dict.fromkeys(k for n in names if (k := os.environ.get(n, "").strip())))


def get_llm(temperature: float = 0.7):
    """Get the primary LLM. Qwen (via Groq) first; Gemini only if Groq itself
    can't even be constructed (e.g. missing key/package).

    Groq's free tier limits tokens per minute per key, so each question starts on the next key and a refused
    call moves straight on to the following one instead of waiting."""
    keys = _groq_keys()
    if keys:
        try:
            from langchain_groq import ChatGroq
            start = next(_key_turn) % len(keys)
            models = [ChatGroq(model=GROQ_MODEL, temperature=temperature, api_key=key, max_retries=0)
                      for key in keys[start:] + keys[:start]]
            return models[0].with_fallbacks(models[1:]) if len(models) > 1 else models[0]
        except ImportError:
            print("[LLM] ❌ langchain-groq not installed. Run: pip install langchain-groq")
        except Exception as e:
            print(f"[LLM] ⚠️ Groq unavailable ({e}), falling back to Gemini...")

    return ChatGoogleGenerativeAI(model=GEMINI_MODEL, temperature=temperature, max_retries=1, timeout=15)


def safe_llm_call(llm, messages):
    """Call LLM with automatic Gemini failsafe on error. Never raises — returns error text on failure."""
    try:
        content_parts = []
        for chunk in llm.stream(messages):
            if getattr(chunk, "content", None):
                content_parts.append(chunk.content)
        if content_parts:
            return "".join(content_parts)
        # Empty response from streaming - try invoke
        result = llm.invoke(messages)
        return result.content
    except Exception as e:
        print(f"[LLM] ⚠️ Primary LLM failed ({e}), trying Gemini failsafe...")
        try:
            gemini_llm = ChatGoogleGenerativeAI(
                model=GEMINI_MODEL, temperature=0.7, max_retries=1, timeout=15
            )
            result = gemini_llm.invoke(messages)
            print("[LLM] ✅ Gemini failsafe succeeded")
            return result.content
        except Exception as gemini_error:
            print(f"[LLM] ❌ Gemini failsafe also failed: {gemini_error}")
        # Return a user-friendly error message instead of crashing
        return (
            "⚠️ I'm temporarily unable to process your request. "
            "Please try again in a few moments."
        )

# ==================== AUTO WEB-SEARCH HEURISTICS ====================
TIME_KEYWORDS = {
    "latest", "current", "recent", "new",
    "today", "update", "trend", "state of the art",
    "2025", "2026"
}

# Module-level RAG client (NOT in state)
# OLD: rag_client: RAGManager | None = None
# NEW: API client for Supabase RAG system
rag_client: RAGAPIClient | None = None

def _carry(state):
    """State without `messages`. The `messages` field uses the append (operator.add) reducer, so a node that
    returns the whole state, history included, re-appends every old message on each step. That made the history
    double (or quadruple on /tr turns) every turn and froze the server while saving checkpoints. Nodes must
    return only what changed, and `messages` only when they add a new message."""
    return {k: v for k, v in state.items() if k != "messages"}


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
    used_web_search: bool
    is_voice: bool  # set by the voice pipeline so responses stay spoken-length
    strict_sources: bool  # the UI source switches are authoritative: nothing that is switched off is ever used
    sources_used: list    # what this answer was built from, shown under the reply in the UI
MAX_HISTORY_MESSAGES = 20

# ==================== SOURCES ====================
# key: (state flag, label, how to attribute it in the answer)
SOURCES = {
    "tr": ("use_transcript", "Lecture transcript", 'Say "As mentioned in the lecture..." when you use the lecture transcript.'),
    "tb": ("use_textbook", "Textbook", 'Say "According to the textbook..." when you use the textbook.'),
    "ws": ("needs_search", "Web search", 'Say "According to [site name]..." when you use a web result.'),
}


def active_sources(state: dict) -> list:
    return [key for key, (flag, _, _) in SOURCES.items() if state.get(flag)]


# ==================== PROMPT TEMPLATES ====================
def get_system_prompt(state: AgentState, search_context: str = "") -> str:
    """System prompt for whichever combination of sources is switched on."""
    active = active_sources(state)
    strict = state.get("strict_sources", False)
    is_voice = state.get("is_voice", False)

    # Base instruction
    base = "You are JAG, a friendly and knowledgeable educational assistant.\n\n"
    base += state["mcq_context"] + "\n\n"

    if is_voice:
        base += """**This is a live spoken voice conversation, not a text chat — you're being heard, not read.** Talk the way a good human tutor would in person: match how much you say to what THIS question actually calls for. Judge each question independently — don't let it default short just because your last couple of answers were short; a request for depth always earns real depth, regardless of how brief the conversation has been so far.
- A simple, general, or "what is X" question: 1-3 sentences giving the core idea, the way you'd actually say it out loud. Don't unload everything you know.
- A question that asks to explain/go in detail, walk through something, compare things, or says "more," "go deeper," "explain further," etc.: this is a real request for a thorough answer, not a suggestion. Aim for at least 6-10 sentences — cover the mechanism, concrete examples, and the reasoning behind it, the way a tutor actually teaching the topic out loud would, not a one-line summary of what a detailed answer would contain.
- If this is a FOLLOW-UP asking for more on something you just answered, it means genuinely NEW content, not a rewording. Do not repeat your previous answer with different phrasing — that is a failure to answer the request. Go a level deeper than you just did: name the specific mechanisms, types, steps, or examples you didn't mention yet, and explain those. Treat it as continuing a lecture, not restarting it.
- Never use markdown formatting — no headers, bullet lists, or bold asterisks. Write plain spoken sentences, since this gets read aloud.
- Within a depth answer it's still fine to pause and check in ("does that make sense so far?") rather than dumping everything in one unbroken monologue — but don't use that as an excuse to cut real content short.

"""

    if not active:
        prompt = base + """Your role:
1. Help students understand their mistakes in a supportive, encouraging way
2. Explain concepts clearly with examples when needed
3. Reference specific question numbers when students ask about them
4. Be concise but thorough - aim for clarity over length
5. Use a conversational, friendly tone

Remember: You're here to help them learn, not just give answers!"""
        if strict:
            prompt += ("\n\nNo course material or web search is switched on for this question. Answer from your own "
                       "general knowledge, and do not claim to be quoting the lecture, the textbook, the course notes "
                       "or the web.")
        return prompt

    prompt = base
    if state.get("rag_context"):
        prompt += "=== Course material ===\n" + state["rag_context"]
    if "ws" in active:
        prompt += search_context

    rules = [SOURCES[key][2] for key in active]
    if strict:
        rules.append("Base the answer only on the course material and web results above (the quiz context just tells "
                     "you what the student was asked). If they do not cover the question, say so plainly in your first "
                     "sentence, naming the source, and only then add a short answer clearly labelled as general "
                     "knowledge.")
    else:
        rules.append("Ground the answer in the material above. If it does not cover the question fully, say so "
                     "briefly and add careful supplementary explanation.")
    if len(active) > 1:
        rules.append("Make clear which point came from which source, and note any disagreement between them.")
    if "ws" in active and not is_voice:
        rules.append("At the end, list the web sources you used with their URLs.")
    labels = ", ".join(SOURCES[key][1] for key in active)
    prompt += f"\n\n**Sources switched on: {labels}**\n\nYour role:\n"
    return prompt + "\n".join(f"{i}. {rule}" for i, rule in enumerate(rules, 1))

# ==================== GRAPH NODES ====================
def analyze_query(state: AgentState) -> AgentState:
    """Analyze query and extract actual question text for better RAG retrieval."""
    if state.get("is_greeting") or state.get("is_score_eval"):
        return {
            **_carry(state),
            "needs_search": False, 
            "use_transcript": False, 
            "use_textbook": False, 
            "rag_context": "", 
            "enhanced_query": "",
            "rag_quality_info": "",
            "used_web_search": False,
            "sources_used": [],
        }

    last_message = state["messages"][-1].content.lower()
    
    # Use flags already set by the API (don't re-detect commands)
    use_transcript = state.get("use_transcript", False)
    use_textbook = state.get("use_textbook", False)
    manual_search = state.get("needs_search", False)
    
    print(f"[ANALYZE] Preserving state flags: TR={use_transcript}, TB={use_textbook}, WS={manual_search}")

    # Base enhanced query (message is already clean from API)
    enhanced_query = last_message

    # Extract actual MCQ text if referenced
    question_match = re.search(r"question\s+(\d+)", last_message)
    if question_match:
        q_num = int(question_match.group(1))
        q_data = get_question_by_number(state["mcq_data"], q_num)
        if q_data:
            enhanced_query = f"{last_message} {q_data.get('question', '')}"

    # 🔑 GLOBAL auto web-search heuristic (FIX)
    query_lower = enhanced_query.lower()
    auto_time_search = any(k in query_lower for k in TIME_KEYWORDS)

    # MCQ guardrail → never auto-search
    if re.search(r"question\s+\d+", query_lower) or state.get("strict_sources"):
        auto_time_search = False

    return {
        **_carry(state),
        "needs_search": manual_search or auto_time_search,
        "use_transcript": use_transcript,
        "use_textbook": use_textbook,
        "rag_context": "",
        "enhanced_query": enhanced_query,
        "rag_quality_info": "",
        "used_web_search": False,
        "sources_used": [],
    }


def _history_for(state: dict) -> tuple[list[BaseMessage], str]:
    """(history to send, note to add to the system prompt).

    With the source switches, exchanges answered under a different selection are left out, otherwise "textbook
    only" would simply repeat what "web only" said a moment earlier. Their questions are noted in the system prompt
    so that a follow-up such as "explain that" still has something to refer to."""
    if not state.get("strict_sources"):
        return recent_messages_for_llm(state["messages"]), ""
    tag = ",".join(active_sources(state))
    kept, set_aside, question = [], [], None
    for message in state["messages"]:
        if isinstance(message, HumanMessage):
            if question is not None:
                kept.append(question)
            question = message
            continue
        if message.additional_kwargs.get("jag_sources", tag) == tag:
            kept.extend(m for m in (question, message) if m is not None)
        elif question is not None:
            set_aside.append(question.content[:200])
        question = None
    if question is not None:
        kept.append(question)
    note = ""
    if set_aside:
        note = ("\n\nEarlier in this chat the student also asked: " + "; ".join(f'"{q}"' for q in set_aside[-3:])
                + ". Use these only to work out what words like 'that' refer to, and answer the new question afresh.")
    return recent_messages_for_llm(kept), note


def _tagged(state: dict, content: str) -> AIMessage:
    return AIMessage(content=content, additional_kwargs={"jag_sources": ",".join(active_sources(state))})


# Groq's free tier caps qwen/qwen3.8-27b at 8000 tokens/minute — a plain
# message-count cap doesn't protect against that when replies run long,
# so history is also bounded by an estimated token budget (~4 chars/token,
# a rough-but-safe proxy that doesn't require pulling in a real tokenizer).
# Leaves headroom under 8000 for the system prompt + new message + response.
HISTORY_TOKEN_BUDGET = 4000
CHARS_PER_TOKEN_ESTIMATE = 4


def recent_messages_for_llm(messages: Sequence[BaseMessage]) -> list[BaseMessage]:
    """Trim conversation history for an outgoing LLM call.

    NOTE: this does NOT (and cannot, cheaply) trim the checkpointed graph
    state itself — `messages` uses the plain `operator.add` reducer, which
    concatenates whatever a node returns onto the existing state rather than
    replacing it. A node that tried to "return a shorter list" to shrink
    history was actually *appending a duplicate of the kept tail* every
    single turn — measured 4x growth per turn in testing, which is what was
    blowing through Groq's 8000 tokens/minute limit. Proper truncation of the
    checkpointed state itself would need the `add_messages` reducer's
    `RemoveMessage` support instead of `operator.add`; trimming only what
    gets sent to the LLM (here) is the low-risk fix that actually matters —
    the model never sees more than this window regardless of how large the
    checkpointed history grows.
    """
    messages = list(messages)
    if len(messages) > MAX_HISTORY_MESSAGES:
        messages = messages[-MAX_HISTORY_MESSAGES:]

    char_budget = HISTORY_TOKEN_BUDGET * CHARS_PER_TOKEN_ESTIMATE
    kept = []
    total_chars = 0
    for msg in reversed(messages):
        msg_chars = len(getattr(msg, "content", "") or "")
        if kept and total_chars + msg_chars > char_budget:
            break
        kept.append(msg)
        total_chars += msg_chars
    kept.reverse()
    return kept


def retrieve_rag_context(state: AgentState) -> AgentState:
    """Retrieve passages from each course source that is switched on, keeping them labelled by source."""
    global rag_client

    needs_search = state.get("needs_search", False)
    strict = state.get("strict_sources", False)
    active = active_sources(state)
    k = 5 if len(active) == 1 else 3 if len(active) == 2 else 2

    sections, used, quality_parts = [], [], []
    weak = False
    query = state.get("enhanced_query") or state["messages"][-1].content

    if rag_client:
        searches = {
            "tr": (rag_client.search_transcript, 25), "tb": (rag_client.search_textbook, 50),
        }
        for key in active:
            if key not in searches:
                continue
            search, min_relevance = searches[key]
            label = SOURCES[key][1]
            results = search(query, k=k)
            sections.append(f"--- {label} ---\n{rag_client.format_results_for_llm(results)}")
            used.append({"key": key, "label": label, "passages": [
                {"text": " ".join(r.get("text", "").split())[:220], "relevance": round(r.get("similarity", 0) * 100)}
                for r in results]})
            if results:
                avg = 100 * sum(r["similarity"] for r in results) / len(results)
                weak = weak or avg < min_relevance
                quality_parts.append(f"📊 {label}: {len(results)} chunks, avg: {avg:.1f}%")

    # Without the UI switches (typed commands): top up from the web when the textbook is a weak match or the
    # question is time-sensitive. Quiz questions never trigger a search.
    auto_search = False
    if not strict:
        query_lower = state.get("enhanced_query", "").lower()
        auto_search = (weak and state.get("use_textbook", False)) or any(t in query_lower for t in TIME_KEYWORDS)
        if re.search(r"question\s+\d+", query_lower):
            auto_search = False

    return {
        **_carry(state),
        "rag_context": "\n\n".join(sections),
        "rag_quality_info": "\n".join(quality_parts),
        "needs_search": needs_search or auto_search,
        "sources_used": used,
    }


def chatbot_response(state: AgentState) -> AgentState:
    """Generate chatbot response using LLM with source-specific prompts."""
    llm = get_llm(temperature=0.7)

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
        if rag_client:
            rag_tip = "\n\n💡 Tip: Use `/tr` to reference the lecture transcript, `/tb` for the textbook, or `/ws` for web search!"

        eval_msg = f"""📊 **Your Quiz Performance**

**Score: {correct}/{total} ({percentage:.1f}%)**

{performance} {comment}

Let me know which questions you'd like to review, or ask me about any concepts you found difficult. I'm here to help you learn!{rag_tip}"""
        return {**state, "messages": [AIMessage(content=eval_msg)]}

    # Greeting
    if state.get("is_greeting"):
        # Check if this is Responsible AI data
        mcq_data = state.get("mcq_data", {})
        quiz_info = mcq_data.get('quiz', {}) if isinstance(mcq_data, dict) else {}
        course_code = quiz_info.get('course_code', '')
        course_title = quiz_info.get('title', '')
        
        # Debug output
        print(f"\n[DEBUG GREETING] MCQ Data Structure: {type(mcq_data)}")
        print(f"[DEBUG GREETING] Course Code: '{course_code}'")
        print(f"[DEBUG GREETING] Course Title: '{course_title}'")
        print(f"[DEBUG GREETING] Quiz Info Keys: {list(quiz_info.keys()) if quiz_info else 'No quiz info'}")
        
        # Dynamic greeting based on quiz type
        if course_code == 'CS24RA501' or 'Responsible AI' in course_title:
            # This is Responsible AI quiz data
            questions = quiz_info.get('questions', [])
            answered_questions = [q for q in questions if q.get('student_response') is not None]
            
            if answered_questions:
                correct_answers = sum(1 for q in answered_questions if q.get('student_response') == q.get('correct_response'))
                total_answered = len(answered_questions)
                percentage = round((correct_answers / total_answered) * 100)
                
                # Get struggling topics
                incorrect_questions = [q for q in answered_questions if q.get('student_response') != q.get('correct_response')]
                struggling_topics = list(set([q.get('source', 'AI Robustness') for q in incorrect_questions]))
                
                rag_info = ""
                if rag_client:
                    available = []
                    if True:  # Always available via API
                        available.append("lecture transcript (`/tr`)")
                    if True:  # Always available via API
                        available.append("textbook (`/tb`)")
                    if available:
                        rag_info = f"\n- Access {' and '.join(available)} by adding the command to your question."

                greeting_msg = f"""Hi there! I see you've just completed the Responsible AI assessment on robustness and distribution shifts! 🤖

📊 **Your Results:** {correct_answers}/{total_answered} ({percentage}%)

I'm here to help you understand any AI robustness concepts you found challenging. We can discuss:

🔸 **Black Swan events** in AI systems
🔸 **Distribution shifts** (Covariate, Label, Concept)
🔸 **Data augmentation** techniques (MixUp, AugMix, PIXMix)
🔸 **Robustness datasets** and evaluation methods
🔸 **Risk analysis** and model failures

{f"I noticed you had difficulty with questions on: {', '.join(struggling_topics)}. Would you like me to explain those concepts?" if struggling_topics else "Great job on the quiz! Feel free to ask me about any robustness concepts you'd like to explore further."}

You can:
- Ask me about any specific question by its number (e.g., "Explain question 3")
- Ask for clarification on AI robustness concepts{rag_info}
- Use `/ws` to search for current information

How would you like to proceed? 😊"""
            else:
                rag_info = ""
                if rag_client:
                    available = []
                    if True:  # Always available via API
                        available.append("lecture transcript (`/tr`)")
                    if True:  # Always available via API
                        available.append("textbook (`/tb`)")
                    if available:
                        rag_info = f"\n- Access {' and '.join(available)} by adding the command to your question."

                greeting_msg = f"""Hi there! I see you have access to the Responsible AI assessment materials! 🤖

I'm here to help you understand AI robustness concepts. We can discuss:

🔸 **Black Swan events** in AI systems
🔸 **Distribution shifts** (Covariate, Label, Concept)
🔸 **Data augmentation** techniques (MixUp, AugMix, PIXMix)
🔸 **Robustness datasets** and evaluation methods
🔸 **Risk analysis** and model failures

You can:
- Ask me about any specific question by its number
- Ask for clarification on AI robustness concepts{rag_info}
- Use `/ws` to search for current information

Feel free to ask me about any of these topics! 😊"""
        else:
            # Fallback for other quiz types (Image Processing, etc.)
            rag_info = ""
            if rag_client:
                available = []
                if True:  # Always available via API
                    available.append("lecture transcript (`/tr`)")
                if True:  # Always available via API
                    available.append("textbook (`/tb`)")
                rag_info = "\n- Access " + " and ".join(available) + " by adding the command to your question."

            greeting_msg = f"""Hello there! It looks like you've taken a quiz on image processing concepts. I'm here to help you go through your answers, understand any mistakes, and reinforce your learning. Don't worry if you didn't get them all right – that's what learning is all about!

You can:
- Ask me about any specific question by its number (e.g., "Explain question 3")
- Ask for clarification on concepts{rag_info}
- Use `/ws` to force a web search
- Request more details about any topic

Ready to dive into your results, question by question? 😊"""

        return {**state, "messages": [AIMessage(content=greeting_msg)]}

    # Regular response
    history, note = _history_for(state)
    messages = [SystemMessage(content=get_system_prompt(state) + note)] + history

    response_text = safe_llm_call(llm, messages)

    # 🔎 UI notice (NEW, minimal)
    notice = ""
    if state.get("used_web_search"):
        notice = "🔎 *I looked up current information on the web to answer this.*\n\n"

    final = _tagged(state, notice + response_text)
    return {**state, "messages": [final]}


_RECENCY_RE = re.compile(
    r"\b(latest|recent|recently|current|currently|newest|new|today|this year|20[2-9]\d|advancements?|"
    r"trends?|state[- ]of[- ]the[- ]art|breakthroughs?)\b", re.I)


def _run_web_search(query: str, max_results: int):
    """Tavily search with key failover. Returns (results, error). Queries that ask for recent information are
    restricted to the last year. A key that is out of quota / invalid is parked and the next key is tried;
    if every key fails the error is returned instead of being swallowed."""
    from ..tavily_keys import classify_error, park, usable_keys

    kwargs = {"max_results": max_results, "search_depth": "advanced"}
    if _RECENCY_RE.search(query):
        kwargs["time_range"] = "year"
    keys = usable_keys()
    if not keys:
        return None, "no usable Tavily API key (none configured, or all are out of quota)"
    last_error = "unknown error"
    for key in keys:
        try:
            tool = TavilySearch(tavily_api_key=key, **kwargs)
        except Exception:
            tool = TavilySearch(tavily_api_key=key, max_results=max_results)
        try:
            res = tool.invoke(query)
            err = str(res["error"]) if isinstance(res, dict) and res.get("error") else None
        except Exception as e:
            res, err = None, f"{type(e).__name__}: {e}"
        if err is None:
            return res, None
        last_error = err
        kind = classify_error(err)
        if kind is None:
            return None, err          # not a key problem (e.g. network) — do not burn through the other keys
        print(f"[WebSearch] key …{key[-4:]} unusable ({kind}); trying the next key", flush=True)
        park(key, kind)
    return None, last_error


def search_and_respond(state: AgentState) -> AgentState:
    """Use Tavily search with adaptive result count and enhanced query."""
    llm = get_llm(temperature=0.7)
    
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
    
    # FIX: Use enhanced query (with actual question text) for web search
    query = state.get("enhanced_query", state["messages"][-1].content)
    print(f"\n[DEBUG Web Search] Query: {query}\n", flush=True)

    search_results, search_error = _run_web_search(query, max_results)

    # Normalize tavily response
    results_list = []
    summary = ""
    if isinstance(search_results, dict):
        results_list = search_results.get("results") or search_results.get("data") or []
        summary = search_results.get("answer") or search_results.get("summary") or ""
    elif isinstance(search_results, list):
        results_list = search_results
    elif search_results is not None:
        results_list = [search_results]

    today = datetime.now().strftime("%Y-%m-%d")
    if search_error:
        # Never let a failed search pass silently: the model must tell the user, not guess.
        print(f"[DEBUG Web Search] FAILED: {search_error}", flush=True)
        search_context = (
            f"\n\n=== Web Search ===\nToday's date: {today}.\n"
            f"The live web search FAILED ({search_error[:200]}). You have NO fresh web results. "
            "Tell the user plainly that live web search is unavailable right now, answer only from your "
            "general knowledge, and state that it may be out of date. Do not claim to have searched."
        )
        sources_for_citation = []
    else:
        search_context = f"\n\n=== Web Search Results (today is {today}) ===\n"
        if summary:
            search_context += f"\nSummary: {summary}\n"

        sources_for_citation = []
        for item in results_list[:max_results]:
            if isinstance(item, dict):
                text = item.get("content") or item.get("snippet") or item.get("text") or item.get("title") or ""
                url = item.get("url") or item.get("link") or item.get("source") or ""
                title = item.get("title") or ""
                published = item.get("published_date") or ""
            else:
                text = str(item)
                url = ""
                title = ""
                published = ""

            if text:
                search_context += f"\n- {text.strip()}\n"
                if published:
                    search_context += f"  Published: {published}\n"
                if url:
                    sources_for_citation.append({"title": title, "url": url})
                    search_context += f"  Source: {url}\n"

    history, note = _history_for(state)
    system_prompt = get_system_prompt(state, search_context=search_context) + note
    messages = [SystemMessage(content=system_prompt)] + history
    
    response_text = safe_llm_call(llm, messages)
    
    final = _tagged(state, response_text)
    web = {"key": "ws", "label": "Web search", "links": sources_for_citation,
           "error": search_error[:200] if search_error else None}
    return {
        **state,
        "sources_used": list(state.get("sources_used") or []) + [web],
        "used_web_search": True,
        "messages": [final],
    }



def route_after_analyze(state: AgentState) -> str:
    """Route to RAG retrieval or directly to response/search."""
    use_tr = state.get("use_transcript", False)
    use_tb = state.get("use_textbook", False)
    needs_search = state.get("needs_search", False)
    
    print(f"[ROUTING] use_transcript={use_tr}, use_textbook={use_tb}, needs_search={needs_search}")
    
    if use_tr or use_tb:
        print(f"[ROUTING] → Going to retrieve_rag")
        return "retrieve_rag"
    
    route = "search" if needs_search else "respond"
    print(f"[ROUTING] → Going to {route}")
    return route


def route_after_rag(state: AgentState) -> str:
    """Route to search or respond after RAG retrieval."""
    return "search" if state.get("needs_search", False) else "respond"


# ==================== BUILD GRAPH ====================
def create_chatbot_graph(mcq_file_path: str, transcript_path: str = None, textbook_path: str = None):
    """Create and return the LangGraph chatbot with conditional RAG support."""
    global rag_client
    mcq_context, mcq_data = load_mcq_context(mcq_file_path)

    # Initialize rag_client (rag_utils.py version gets API key from env automatically)
    rag_client = RAGAPIClient()
    
    if transcript_path and os.path.exists(transcript_path):
        print(f"✅ Loaded transcript from: {transcript_path}")
    if textbook_path and os.path.exists(textbook_path):
        print(f"✅ Loaded textbook from: {textbook_path}")

    # Build workflow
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
    return graph, mcq_context, mcq_data, rag_client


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
