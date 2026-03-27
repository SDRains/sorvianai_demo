"""LLM-based document metadata extraction using Ollama.

Sends full document text to the local LLM with structured prompts to extract:
- keywords, themes/topics, summary, category, entities, content_type

Uses Ollama's JSON mode for reliable structured output.
"""

import json
import logging
from dataclasses import dataclass, field

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


@dataclass
class DocumentMetadata:
    """Structured metadata extracted from a document by the LLM."""

    keywords: list[str] = field(default_factory=list)
    themes: list[str] = field(default_factory=list)
    summary: str = ""
    category: str = "general"
    entities: dict = field(default_factory=dict)
    content_type: str = "narrative"


# Truncate to ~24k chars to keep latency reasonable
_MAX_CHARS = 24000

_PROMPT = """You are a document analysis assistant. Analyze the following document and extract structured metadata.

Return ONLY a valid JSON object with these exact keys:
{{
  "keywords": ["keyword1", "keyword2", ...],
  "themes": ["theme1", "theme2", ...],
  "summary": "2-3 sentence summary of the document",
  "category": "one of: proposal, report, manual, spreadsheet, presentation, email, memo, policy, contract, invoice, meeting-notes, technical-spec, general",
  "entities": {{
    "people": ["name1", "name2"],
    "companies": ["company1"],
    "products": ["product1"],
    "dates": ["2024-01-15", "Q1 2024"]
  }},
  "content_type": "one of: narrative, table-heavy, code, mixed, list-heavy"
}}

Document text:
---
{document_text}
---

JSON output:"""


async def extract_document_metadata(
    text: str,
    file_name: str = "",
    mime_type: str = "",
) -> DocumentMetadata:
    """Extract structured metadata from document text using Ollama LLM.

    Truncates long documents. Returns defaults on failure (never blocks pipeline).
    """
    enrichment_text = text[:_MAX_CHARS]
    if len(text) > _MAX_CHARS:
        enrichment_text += "\n\n[... document truncated for analysis ...]"

    prompt = _PROMPT.format(document_text=enrichment_text)

    try:
        async with httpx.AsyncClient(timeout=180.0) as client:
            resp = await client.post(
                f"{settings.ollama_base_url}/api/generate",
                json={
                    "model": settings.ollama_chat_model,
                    "prompt": prompt,
                    "stream": False,
                    "format": "json",
                    "options": {
                        "temperature": 0.1,
                        "num_predict": 1024,
                    },
                },
            )

            if resp.status_code != 200:
                logger.error(f"Ollama enrichment failed: {resp.status_code}")
                return DocumentMetadata()

            data = resp.json()
            raw_text = data.get("response", "")

        parsed = json.loads(raw_text)
        return DocumentMetadata(
            keywords=parsed.get("keywords", [])[:15],
            themes=parsed.get("themes", [])[:5],
            summary=parsed.get("summary", "")[:500],
            category=parsed.get("category", "general"),
            entities=parsed.get("entities", {}),
            content_type=parsed.get("content_type", "narrative"),
        )

    except json.JSONDecodeError as e:
        logger.warning(f"Failed to parse enrichment JSON for {file_name}: {e}")
        return DocumentMetadata()
    except Exception as e:
        logger.error(f"Enrichment failed for {file_name}: {e}")
        return DocumentMetadata()
