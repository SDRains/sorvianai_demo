"""Ollama embedding client.

Sends text chunks to the local Ollama server for embedding generation
using the nomic-embed-text model (768 dimensions).
"""

import logging

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

# Maximum chunks per batch request to Ollama
_BATCH_SIZE = 32


async def embed_texts(texts: list[str]) -> list[list[float]]:
    """Generate embeddings for a list of texts using Ollama.

    Automatically batches requests to avoid overwhelming the model.
    Returns a list of embedding vectors (768-dim each for nomic-embed-text).
    """
    all_embeddings: list[list[float]] = []

    async with httpx.AsyncClient(timeout=300.0) as client:
        for i in range(0, len(texts), _BATCH_SIZE):
            batch = texts[i : i + _BATCH_SIZE]

            resp = await client.post(
                f"{settings.ollama_base_url}/api/embed",
                json={
                    "model": settings.ollama_embed_model,
                    "input": batch,
                },
            )

            if resp.status_code != 200:
                raise RuntimeError(
                    f"Ollama embed failed: {resp.status_code} {resp.text[:200]}"
                )

            data = resp.json()
            embeddings = data.get("embeddings", [])

            if len(embeddings) != len(batch):
                raise RuntimeError(
                    f"Ollama returned {len(embeddings)} embeddings for {len(batch)} inputs"
                )

            all_embeddings.extend(embeddings)
            logger.debug(f"Embedded batch {i // _BATCH_SIZE + 1}, {len(batch)} texts")

    return all_embeddings


async def embed_single(text: str) -> list[float]:
    """Generate embedding for a single text. Convenience wrapper."""
    results = await embed_texts([text])
    return results[0]
