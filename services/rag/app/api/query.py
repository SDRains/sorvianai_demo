"""RAG query API endpoint.

POST /query — Ask a question against the user's knowledge base
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.services.rag import query as rag_query

router = APIRouter(tags=["query"])


class QueryRequest(BaseModel):
    user_id: str
    question: str


class SourceResponse(BaseModel):
    file_name: str
    file_path: str
    provider: str
    web_url: str | None
    relevance_score: float
    snippet: str
    category: str | None = None
    document_summary: str | None = None


class QueryResponse(BaseModel):
    answer: str
    confidence: float
    sources: list[SourceResponse]


@router.post("/query", response_model=QueryResponse)
async def query_endpoint(request: QueryRequest):
    """Ask a question against the user's indexed knowledge base."""
    if not request.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty")

    try:
        result = await rag_query(request.user_id, request.question)

        return QueryResponse(
            answer=result.answer,
            confidence=result.confidence,
            sources=[
                SourceResponse(
                    file_name=s.file_name,
                    file_path=s.file_path,
                    provider=s.provider,
                    web_url=s.web_url,
                    relevance_score=s.relevance_score,
                    snippet=s.snippet,
                    category=s.category,
                    document_summary=s.document_summary,
                )
                for s in result.sources
            ],
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
