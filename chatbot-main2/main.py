"""
MCQ Analysis Chatbot using LangGraph with conditional RAG - Main Application
Enhanced with better RAG queries and adaptive chunk retrieval
"""

import os
import asyncio
from graph import create_chatbot_graph, visualize_graph
from utils import load_mcq_context, calculate_score
from dotenv import load_dotenv
from langchain_core.messages import HumanMessage

load_dotenv()

# Typing delay for natural feel (seconds)
TYPING_DELAY = float(os.getenv("TYPING_DELAY", "0"))

def main():
    print("🤖 MCQ Analysis Chatbot with LangGraph + Conditional RAG\n")

    mcq_file = input("Enter the path to your MCQ JSON file: ").strip()
    if not os.path.exists(mcq_file):
        print(f"❌ Error: File '{mcq_file}' not found!")
        return

    transcript_file = input("Enter the path to your lecture transcript (txt file) [or press Enter to skip]: ").strip()
    if transcript_file and not os.path.exists(transcript_file):
        print(f"⚠️  Warning: Transcript file '{transcript_file}' not found. Continuing without it.")
        transcript_file = None

    textbook_file = input("Enter the path to your textbook (txt file) [or press Enter to skip]: ").strip()
    if textbook_file and not os.path.exists(textbook_file):
        print(f"⚠️  Warning: Textbook file '{textbook_file}' not found. Continuing without it.")
        textbook_file = None

    if transcript_file or textbook_file:
        print("\n🔄 Loading and indexing materials...")

    # Create graph and RAG manager
    graph, mcq_context, mcq_data, rag_manager = create_chatbot_graph(mcq_file, transcript_file, textbook_file)

    print("\n📊 Generating graph visualization...\n")
    visualize_graph(graph)

    score_info = calculate_score(mcq_data)

    # Use isolated threads to avoid state bleed
    config_greet = {"configurable": {"thread_id": "boot-greet"}}
    config_score = {"configurable": {"thread_id": "boot-score"}}
    config_chat = {"configurable": {"thread_id": "chat-1"}}

    # Initial greeting
    greeting_result = graph.invoke(
        {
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
        },
        config_greet,
    )

    print(f"🤖 JAG: {greeting_result['messages'][-1].content}\n")
    print("=" * 60)

    # Score evaluation
    score_result = graph.invoke(
        {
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
        },
        config_score,
    )

    print(f"\n🤖 JAG: {score_result['messages'][-1].content}\n")
    print("=" * 60)

    # Commands and tips
    command_tips = "\n💡 Commands: 'quit' to exit, 'score' to see results again"
    if rag_manager and (rag_manager.transcript_store or rag_manager.textbook_store):
        command_tips += "\n💡 Use /tr in your message to reference transcript, /tb to reference textbook, /ws for web search"
        command_tips += "\n   Example: 'Explain question 3 /tr' or 'What is edge detection? /tr /tb /ws'"
        command_tips += "\n   💡 Tip: When you ask about a specific question, I'll automatically search for the actual question content!\n"
    else:
        command_tips += "\n"
    print(command_tips)

    # Streaming helper
    async def stream_graph_response(graph, input_state, config, typing_delay: float = 0.0):
        print("\n🤖 JAG: ", end="", flush=True)
        got_token = False
        async for event in graph.astream_events(input_state, config, version="v1"):
            if event["event"] in ("on_chat_model_stream", "on_llm_stream"):
                chunk = event["data"].get("chunk")
                if chunk is None:
                    continue
                text = getattr(chunk, "content", None) or getattr(chunk, "text", None) or ""
                if text:
                    print(text, end="", flush=True)
                    got_token = True
                    if typing_delay > 0:
                        await asyncio.sleep(typing_delay)
            elif event["event"] in ("on_chat_model_end", "on_llm_end") and got_token:
                print()
        if not got_token:
            # Fallback for non-streaming nodes
            result = graph.invoke(input_state, config)
            print(result["messages"][-1].content)
        print()

    # Chat loop
    while True:
        user_input = input("You: ").strip()
        if user_input.lower() == "quit":
            print("\n👋 JAG: Goodbye! Keep learning and don't hesitate to ask questions next time!")
            break
        if user_input.lower() == "score":
            print(f"\n📊 Your Score: {score_info['correct']}/{score_info['total']} ({score_info['percentage']:.1f}%)")
            print(f"✅ Correct: {score_info['correct']}")
            print(f"❌ Incorrect: {score_info['incorrect']}\n")
            continue
        if not user_input:
            continue

        # Stream response
        input_state = {
            "messages": [HumanMessage(content=user_input)],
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

        asyncio.run(stream_graph_response(graph, input_state, config_chat, typing_delay=TYPING_DELAY))


if __name__ == "__main__":
    main()
