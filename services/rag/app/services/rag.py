"""Hybrid RAG query pipeline.

1. Parse user question for intent/filters (LLM)
2. SQL pre-filter using document metadata (category, keywords, themes)
3. Vector similarity search within pre-filtered set
4. Full-text keyword search in parallel
5. Re-rank combining vector + keyword + metadata relevance
6. Build enriched context with document summaries
7. Generate answer with source attribution
"""

import asyncio
import json
import logging
from dataclasses import dataclass, field

import httpx
from sqlalchemy import text

from app.config import settings
from app.dependencies import _pg_session_factory
from app.services.embedder import embed_single

logger = logging.getLogger(__name__)

_TOP_K_VECTOR = 20
_TOP_K_KEYWORD = 10
_FINAL_TOP_K = 8
_SIMILARITY_THRESHOLD = 0.25


@dataclass
class QueryFilters:
    refined_query: str = ""
    keywords: list[str] = field(default_factory=list)
    category_filter: str | None = None
    search_terms: str = ""


@dataclass
class Source:
    file_name: str
    file_path: str
    provider: str
    web_url: str | None
    relevance_score: float
    snippet: str
    category: str | None = None
    document_summary: str | None = None


@dataclass
class QueryResult:
    answer: str
    confidence: float
    sources: list[Source]


# ─── Step 1: Parse Question Intent ──────────────────────────

_QUERY_PARSE_PROMPT = """Analyze this user question and extract search parameters.
Return ONLY valid JSON:

{{
  "refined_query": "the core question rephrased for semantic search",
  "keywords": ["key", "specific", "terms"],
  "category_filter": null,
  "search_terms": "important words for full-text search"
}}

For category_filter, use null unless the question clearly refers to a specific document type. Valid values: "proposal","report","manual","spreadsheet","presentation","email","memo","policy","contract","invoice","meeting-notes","technical-spec","general"

User question: {question}

JSON output:"""


async def _parse_query_intent(question: str) -> QueryFilters:
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{settings.ollama_base_url}/api/generate",
                json={
                    "model": settings.ollama_chat_model,
                    "prompt": _QUERY_PARSE_PROMPT.format(question=question),
                    "stream": False,
                    "format": "json",
                    "options": {"temperature": 0.1, "num_predict": 256},
                },
            )

            if resp.status_code != 200:
                return QueryFilters(refined_query=question, search_terms=question)

            data = resp.json()
            parsed = json.loads(data.get("response", "{}"))

            return QueryFilters(
                refined_query=parsed.get("refined_query", question),
                keywords=parsed.get("keywords", []),
                category_filter=parsed.get("category_filter"),
                search_terms=parsed.get("search_terms", question),
            )
    except Exception as e:
        logger.warning(f"Query intent parsing failed: {e}")
        return QueryFilters(refined_query=question, search_terms=question)


# ─── Step 2: Metadata Pre-Filter ────────────────────────────

async def _get_matching_file_ids(
    user_id: str, filters: QueryFilters
) -> list[str] | None:
    conditions = ["user_id = :user_id"]
    params: dict = {"user_id": user_id}
    has_filter = False

    if filters.category_filter:
        conditions.append("category = :category")
        params["category"] = filters.category_filter
        has_filter = True

    if filters.search_terms:
        conditions.append("search_vector @@ plainto_tsquery('english', :search_terms)")
        params["search_terms"] = filters.search_terms
        has_filter = True

    if not has_filter:
        return None

    sql = text(f"""
        SELECT DISTINCT file_id
        FROM document_metadata
        WHERE {' AND '.join(conditions)}
        LIMIT 50
    """)

    async with _pg_session_factory() as session:
        result = await session.execute(sql, params)
        rows = result.fetchall()

    file_ids = [row.file_id for row in rows]

    if not file_ids:
        logger.info("Metadata filter returned 0 results, falling back to unfiltered")
        return None

    return file_ids


# ─── Step 3: Vector Search ──────────────────────────────────

async def _vector_search(
    user_id: str, embedding: list[float], file_ids: list[str] | None,
) -> list[dict]:
    embedding_str = "[" + ",".join(str(x) for x in embedding) + "]"

    params: dict = {
        "embedding": embedding_str,
        "user_id": user_id,
        "limit": _TOP_K_VECTOR,
    }

    file_id_clause = ""
    if file_ids:
        file_id_clause = "AND file_id = ANY(:file_ids)"
        params["file_ids"] = file_ids

    sql = text(f"""
        SELECT
            file_id, file_name, file_path, provider, web_url,
            content, chunk_index,
            COALESCE(section_title, '') as section_title,
            COALESCE(position_context, '') as position_context,
            1 - (embedding <=> CAST(:embedding AS vector)) as similarity
        FROM document_chunks
        WHERE user_id = :user_id {file_id_clause}
        ORDER BY embedding <=> CAST(:embedding AS vector)
        LIMIT :limit
    """)

    async with _pg_session_factory() as session:
        result = await session.execute(sql, params)
        rows = result.fetchall()

    return [
        {
            "file_id": row.file_id, "file_name": row.file_name,
            "file_path": row.file_path, "provider": row.provider,
            "web_url": row.web_url, "content": row.content,
            "chunk_index": row.chunk_index,
            "section_title": row.section_title,
            "position_context": row.position_context,
            "similarity": float(row.similarity),
            "source": "vector",
        }
        for row in rows
        if float(row.similarity) >= _SIMILARITY_THRESHOLD
    ]


# ─── Step 4: Keyword Search ─────────────────────────────────

async def _keyword_search(
    user_id: str, search_terms: str, file_ids: list[str] | None,
) -> list[dict]:
    if not search_terms.strip():
        return []

    params: dict = {
        "user_id": user_id,
        "search_terms": search_terms,
        "limit": _TOP_K_KEYWORD,
    }

    file_id_clause = ""
    if file_ids:
        file_id_clause = "AND file_id = ANY(:file_ids)"
        params["file_ids"] = file_ids

    sql = text(f"""
        SELECT
            file_id, file_name, file_path, provider, web_url,
            content, chunk_index,
            COALESCE(section_title, '') as section_title,
            COALESCE(position_context, '') as position_context,
            ts_rank_cd(content_search, plainto_tsquery('english', :search_terms)) as rank
        FROM document_chunks
        WHERE user_id = :user_id
          AND content_search @@ plainto_tsquery('english', :search_terms)
          {file_id_clause}
        ORDER BY rank DESC
        LIMIT :limit
    """)

    async with _pg_session_factory() as session:
        result = await session.execute(sql, params)
        rows = result.fetchall()

    return [
        {
            "file_id": row.file_id, "file_name": row.file_name,
            "file_path": row.file_path, "provider": row.provider,
            "web_url": row.web_url, "content": row.content,
            "chunk_index": row.chunk_index,
            "section_title": row.section_title,
            "position_context": row.position_context,
            "keyword_rank": float(row.rank),
            "source": "keyword",
        }
        for row in rows
    ]


# ─── Step 5: Re-Ranking ─────────────────────────────────────

def _rerank_results(
    vector_results: list[dict], keyword_results: list[dict], filters: QueryFilters,
) -> list[dict]:
    combined: dict[tuple, dict] = {}

    if vector_results:
        max_sim = max(r["similarity"] for r in vector_results)
        min_sim = min(r["similarity"] for r in vector_results)
        sim_range = max_sim - min_sim if max_sim != min_sim else 1.0

        for r in vector_results:
            key = (r["file_id"], r["chunk_index"])
            r["norm_similarity"] = (r["similarity"] - min_sim) / sim_range
            combined[key] = r

    if keyword_results:
        max_rank = max(r["keyword_rank"] for r in keyword_results)
        min_rank = min(r["keyword_rank"] for r in keyword_results)
        rank_range = max_rank - min_rank if max_rank != min_rank else 1.0

        for r in keyword_results:
            key = (r["file_id"], r["chunk_index"])
            r["norm_keyword"] = (r["keyword_rank"] - min_rank) / rank_range
            if key in combined:
                combined[key]["norm_keyword"] = r["norm_keyword"]
                combined[key]["source"] = "both"
            else:
                r["norm_similarity"] = 0.0
                combined[key] = r

    for r in combined.values():
        vector_score = r.get("norm_similarity", 0.0) * 0.55
        keyword_score = r.get("norm_keyword", 0.0) * 0.30

        metadata_bonus = 0.0
        if r.get("source") == "both":
            metadata_bonus += 0.5
        if r.get("section_title"):
            title_lower = r["section_title"].lower()
            for kw in filters.keywords:
                if kw.lower() in title_lower:
                    metadata_bonus += 0.3
                    break

        r["final_score"] = vector_score + keyword_score + (metadata_bonus * 0.15)

    ranked = sorted(combined.values(), key=lambda r: r["final_score"], reverse=True)
    return ranked[:_FINAL_TOP_K]


# ─── Step 6: Build Context ──────────────────────────────────

async def _build_enriched_context(
    user_id: str, ranked_chunks: list[dict]
) -> tuple[str, dict[str, dict]]:
    file_ids = list(set(r["file_id"] for r in ranked_chunks))
    file_meta_map: dict[str, dict] = {}

    if file_ids:
        sql = text("""
            SELECT file_id, summary, category, keywords, themes
            FROM document_metadata
            WHERE user_id = :user_id AND file_id = ANY(:file_ids)
        """)
        async with _pg_session_factory() as session:
            result = await session.execute(sql, {"user_id": user_id, "file_ids": file_ids})
            for row in result.fetchall():
                file_meta_map[row.file_id] = {
                    "summary": row.summary or "",
                    "category": row.category or "",
                    "keywords": row.keywords or [],
                    "themes": row.themes or [],
                }

    context_parts = []
    seen_summaries: set[str] = set()

    for chunk in ranked_chunks:
        file_id = chunk["file_id"]
        meta = file_meta_map.get(file_id, {})

        doc_header = f"[Source: {chunk['file_name']} ({chunk['file_path']})]"
        if file_id not in seen_summaries and meta.get("summary"):
            doc_header += f"\nDocument summary: {meta['summary']}"
            seen_summaries.add(file_id)

        section_note = ""
        if chunk.get("section_title"):
            section_note = f"\nSection: {chunk['section_title']}"

        context_parts.append(f"{doc_header}{section_note}\n{chunk['content']}")

    return "\n\n---\n\n".join(context_parts), file_meta_map


# ─── Step 7: Generate Answer ────────────────────────────────

_SYSTEM_PROMPT = """You are a helpful assistant that answers questions based ONLY on the provided context from the user's knowledge base documents.

Rules:
1. Answer ONLY based on the provided context. Do not use any external knowledge.
2. If the context doesn't contain enough information, say so clearly.
3. Cite which source documents you used by referencing their file names.
4. When possible, mention the specific section where you found the information.
5. At the end of your answer, on a new line, provide a confidence rating as: CONFIDENCE: 0.XX

Confidence scale:
- 0.9-1.0: Context directly and completely answers the question
- 0.7-0.89: Context mostly answers the question with minor gaps
- 0.5-0.69: Context partially answers the question
- 0.3-0.49: Context has some relevant information
- 0.0-0.29: Context is barely relevant"""


async def _generate_answer(question: str, context: str) -> tuple[str, float]:
    user_prompt = f"Context from knowledge base:\n{context}\n\nQuestion: {question}"

    async with httpx.AsyncClient(timeout=120.0) as client:
        resp = await client.post(
            f"{settings.ollama_base_url}/api/chat",
            json={
                "model": settings.ollama_chat_model,
                "messages": [
                    {"role": "system", "content": _SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt},
                ],
                "stream": False,
            },
        )

        if resp.status_code != 200:
            raise RuntimeError(f"Ollama chat failed: {resp.status_code}")

        data = resp.json()
        full_answer = data.get("message", {}).get("content", "")

    confidence = 0.5
    clean_lines = []
    for line in full_answer.strip().split("\n"):
        if line.strip().upper().startswith("CONFIDENCE:"):
            try:
                conf_str = line.strip().split(":", 1)[1].strip()
                confidence = max(0.0, min(1.0, float(conf_str)))
            except (ValueError, IndexError):
                pass
        else:
            clean_lines.append(line)

    return "\n".join(clean_lines).strip(), confidence


# ─── Main Query ──────────────────────────────────────────────

async def query(user_id: str, question: str) -> QueryResult:
    # Step 1: Parse intent
    filters = await _parse_query_intent(question)

    # Step 2: Pre-filter by metadata
    file_ids = await _get_matching_file_ids(user_id, filters)

    # Step 3: Embed question
    query_text = filters.refined_query or question
    question_embedding = await embed_single(query_text)

    # Steps 3+4: Vector and keyword search in parallel
    vector_results, keyword_results = await asyncio.gather(
        _vector_search(user_id, question_embedding, file_ids),
        _keyword_search(user_id, filters.search_terms, file_ids),
    )

    # Fallback to unfiltered if filtered returned nothing
    if not vector_results and not keyword_results and file_ids is not None:
        logger.info("Filtered search empty, trying unfiltered fallback")
        vector_results, keyword_results = await asyncio.gather(
            _vector_search(user_id, question_embedding, None),
            _keyword_search(user_id, filters.search_terms, None),
        )

    if not vector_results and not keyword_results:
        return QueryResult(
            answer="I couldn't find any relevant information in your knowledge base to answer this question.",
            confidence=0.0,
            sources=[],
        )

    # Step 5: Re-rank
    ranked = _rerank_results(vector_results, keyword_results, filters)

    # Step 6: Build context
    context, file_meta_map = await _build_enriched_context(user_id, ranked)

    # Step 7: Generate answer
    answer, llm_confidence = await _generate_answer(question, context)

    if ranked:
        avg_score = sum(r.get("final_score", 0) for r in ranked) / len(ranked)
        confidence = round((avg_score * 0.4 + llm_confidence * 0.6), 2)
    else:
        confidence = round(llm_confidence * 0.5, 2)

    sources: list[Source] = []
    seen_files: set[str] = set()
    for chunk in ranked:
        file_key = f"{chunk['provider']}:{chunk['file_id']}"
        if file_key not in seen_files:
            seen_files.add(file_key)
            meta = file_meta_map.get(chunk["file_id"], {})
            sources.append(
                Source(
                    file_name=chunk["file_name"],
                    file_path=chunk["file_path"],
                    provider=chunk["provider"],
                    web_url=chunk["web_url"],
                    relevance_score=round(chunk.get("final_score", 0), 3),
                    snippet=chunk["content"][:200] + ("..." if len(chunk["content"]) > 200 else ""),
                    category=meta.get("category"),
                    document_summary=meta.get("summary"),
                )
            )

    return QueryResult(answer=answer, confidence=confidence, sources=sources)
