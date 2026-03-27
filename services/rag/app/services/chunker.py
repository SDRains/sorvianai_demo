"""Text chunking with overlap using tiktoken for token counting.

Supports two modes:
- chunk_document(ParsedDocument): Section-aware chunking with heading context
- chunk_text(str): Legacy flat text chunking
"""

import logging
from dataclasses import dataclass, field

import tiktoken

from app.config import settings

logger = logging.getLogger(__name__)

_encoding = tiktoken.get_encoding("cl100k_base")
_SEPARATORS = ["\n\n", "\n", ". ", " "]


@dataclass
class Chunk:
    content: str
    chunk_index: int
    token_count: int
    metadata: dict = field(default_factory=dict)


def _count_tokens(text: str) -> int:
    return len(_encoding.encode(text))


def _split_text(text: str, separator: str) -> list[str]:
    if not separator:
        return list(text)
    parts = text.split(separator)
    result = []
    for i, part in enumerate(parts):
        if i < len(parts) - 1:
            result.append(part + separator)
        elif part:
            result.append(part)
    return [p for p in result if p.strip()]


def _recursive_split(text: str, separators: list[str], chunk_size: int) -> list[str]:
    if not separators:
        return [text]
    separator = separators[0]
    remaining = separators[1:]
    parts = _split_text(text, separator)
    result = []
    for part in parts:
        if _count_tokens(part) <= chunk_size:
            result.append(part)
        elif remaining:
            result.extend(_recursive_split(part, remaining, chunk_size))
        else:
            result.append(part)
    return result


# ─── Section-Aware Chunking ──────────────────────────────────


def chunk_document(parsed_doc) -> list[Chunk]:
    """Split a ParsedDocument into overlapping chunks with structural context.

    Groups elements by section headings and prepends heading context to chunks.
    """
    from app.services.parser import ParsedDocument

    if not isinstance(parsed_doc, ParsedDocument) or not parsed_doc.elements:
        return []

    sections = _build_sections(parsed_doc.elements)
    all_chunks: list[Chunk] = []
    total_sections = len(sections)

    for section_idx, section in enumerate(sections):
        heading = section["title"]
        text = section["text"]

        if not text.strip():
            continue

        if section_idx == 0:
            position = "beginning"
        elif section_idx == total_sections - 1:
            position = "end"
        else:
            position = "middle"

        heading_prefix = f"[Section: {heading}]\n" if heading else ""
        heading_tokens = _count_tokens(heading_prefix) if heading_prefix else 0
        effective_size = settings.chunk_size - heading_tokens

        raw_chunks = _chunk_text_internal(text, effective_size, settings.chunk_overlap)

        for raw_chunk in raw_chunks:
            content = heading_prefix + raw_chunk.content if heading_prefix else raw_chunk.content
            all_chunks.append(
                Chunk(
                    content=content,
                    chunk_index=len(all_chunks),
                    token_count=_count_tokens(content),
                    metadata={
                        "section_title": heading,
                        "position_context": position,
                    },
                )
            )

    if not all_chunks:
        return chunk_text(parsed_doc.full_text)

    return all_chunks


def _build_sections(elements) -> list[dict]:
    """Group parsed elements into sections based on Title/Header elements."""
    sections = []
    current_title = ""
    current_texts = []

    for el in elements:
        if el.element_type in ("Title", "Header"):
            if current_texts:
                sections.append({
                    "title": current_title,
                    "text": "\n\n".join(current_texts),
                })
            current_title = el.text
            current_texts = []
        else:
            current_texts.append(el.text)

    if current_texts:
        sections.append({
            "title": current_title,
            "text": "\n\n".join(current_texts),
        })

    if not sections:
        all_text = "\n\n".join(el.text for el in elements if el.text.strip())
        sections = [{"title": "", "text": all_text}]

    return sections


# ─── Flat Text Chunking (Legacy) ─────────────────────────────


def chunk_text(text: str) -> list[Chunk]:
    """Split plain text into overlapping chunks. Legacy interface."""
    return _chunk_text_internal(text, settings.chunk_size, settings.chunk_overlap)


def _chunk_text_internal(
    text: str, chunk_size: int, chunk_overlap: int
) -> list[Chunk]:
    """Internal chunking implementation."""
    if not text or not text.strip():
        return []

    total_tokens = _count_tokens(text)
    if total_tokens <= chunk_size:
        return [
            Chunk(
                content=text.strip(),
                chunk_index=0,
                token_count=total_tokens,
                metadata={},
            )
        ]

    chunks: list[Chunk] = []
    current_parts: list[str] = []
    current_tokens = 0
    pieces = _recursive_split(text, _SEPARATORS, chunk_size)

    for piece in pieces:
        piece_tokens = _count_tokens(piece)

        if piece_tokens > chunk_size:
            if current_parts:
                chunk_str = "".join(current_parts).strip()
                if chunk_str:
                    chunks.append(
                        Chunk(
                            content=chunk_str,
                            chunk_index=len(chunks),
                            token_count=_count_tokens(chunk_str),
                            metadata={},
                        )
                    )
                current_parts = []
                current_tokens = 0

            tokens = _encoding.encode(piece)
            for i in range(0, len(tokens), chunk_size - chunk_overlap):
                token_slice = tokens[i : i + chunk_size]
                decoded = _encoding.decode(token_slice).strip()
                if decoded:
                    chunks.append(
                        Chunk(
                            content=decoded,
                            chunk_index=len(chunks),
                            token_count=len(token_slice),
                            metadata={},
                        )
                    )
            continue

        if current_tokens + piece_tokens > chunk_size:
            chunk_str = "".join(current_parts).strip()
            if chunk_str:
                chunks.append(
                    Chunk(
                        content=chunk_str,
                        chunk_index=len(chunks),
                        token_count=_count_tokens(chunk_str),
                        metadata={},
                    )
                )

            overlap_parts: list[str] = []
            overlap_tokens = 0
            for part in reversed(current_parts):
                part_tok = _count_tokens(part)
                if overlap_tokens + part_tok > chunk_overlap:
                    break
                overlap_parts.insert(0, part)
                overlap_tokens += part_tok

            current_parts = overlap_parts
            current_tokens = overlap_tokens

        current_parts.append(piece)
        current_tokens += piece_tokens

    if current_parts:
        chunk_str = "".join(current_parts).strip()
        if chunk_str:
            chunks.append(
                Chunk(
                    content=chunk_str,
                    chunk_index=len(chunks),
                    token_count=_count_tokens(chunk_str),
                    metadata={},
                )
            )

    return chunks
