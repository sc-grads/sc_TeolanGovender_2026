import json
import requests


OLLAMA_URL = "http://localhost:11434/api/chat"
MODEL = "qwen2.5:3b"


def generate_response(messages):
    """
    Send messages to Ollama and return the complete response.
    Retained for existing non-streaming functionality.
    """

    response = requests.post(
        OLLAMA_URL,
        json={
            "model": MODEL,
            "messages": messages,
            "stream": False
        },
        timeout=120
    )

    response.raise_for_status()

    result = response.json()

    return result["message"]["content"]


def stream_response(messages):
    """
    Stream response chunks from Ollama.

    Yields individual pieces of the assistant's response
    as they become available.
    """

    with requests.post(
        OLLAMA_URL,
        json={
            "model": MODEL,
            "messages": messages,
            "stream": True
        },
        stream=True,
        timeout=(10, 300)
    ) as response:

        response.raise_for_status()

        for line in response.iter_lines(decode_unicode=True):

            if not line:
                continue

            chunk = json.loads(line)

            content = chunk.get("message", {}).get("content", "")

            if content:
                yield content

            if chunk.get("done", False):
                break
