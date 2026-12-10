from pathlib import Path

import chromadb
import requests


# Store the vector database inside the Flask project.
CHROMA_PATH = Path(__file__).resolve().parent.parent / "chroma_db"

OLLAMA_URL = "http://localhost:11434/api/embed"
EMBEDDING_MODEL = "nomic-embed-text"

client = chromadb.PersistentClient(path=str(CHROMA_PATH))

product_collection = client.get_or_create_collection(
    name="products",
    metadata={"hnsw:space": "cosine"}
)


def generate_embeddings(texts):
    """Convert a list of texts into vector embeddings."""

    response = requests.post(
        OLLAMA_URL,
        json={
            "model": EMBEDDING_MODEL,
            "input": texts
        },
        timeout=120
    )

    response.raise_for_status()

    return response.json()["embeddings"]
