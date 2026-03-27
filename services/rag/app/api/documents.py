"""Documents API endpoint.

GET /documents?user_id=... — List all indexed documents with metadata
"""

from fastapi import APIRouter, HTTPException, Query
from bson import ObjectId
from sqlalchemy import text

from app.dependencies import _pg_session_factory, get_mongo_db
from app.models.mongo import CRAWL_DOCUMENTS_COLLECTION, CRAWL_JOBS_COLLECTION

router = APIRouter(tags=["documents"])


@router.get("/documents")
async def list_documents(user_id: str = Query(...)):
    """List all indexed documents for a user, enriched with metadata."""
    db = get_mongo_db()

    # Find the latest completed crawl job
    job = await db[CRAWL_JOBS_COLLECTION].find_one(
        {"userId": ObjectId(user_id), "status": "completed"},
        sort=[("createdAt", -1)],
    )

    if not job:
        return {"documents": [], "summary": {"total": 0, "embedded": 0, "chunks": 0}}

    job_id = job["_id"]

    # Get all non-folder documents from this job
    cursor = db[CRAWL_DOCUMENTS_COLLECTION].find(
        {"jobId": job_id, "isFolder": False},
        {
            "fileName": 1, "filePath": 1, "provider": 1, "mimeType": 1,
            "fileSize": 1, "status": 1, "chunkCount": 1, "webUrl": 1,
            "fileId": 1, "error": 1,
        },
    ).sort("filePath", 1)

    mongo_docs = []
    file_ids = []
    async for doc in cursor:
        mongo_docs.append(doc)
        if doc.get("fileId"):
            file_ids.append(doc["fileId"])

    # Fetch metadata from PostgreSQL for all file IDs
    meta_map: dict[str, dict] = {}
    if file_ids:
        sql = text("""
            SELECT file_id, summary, category, content_type, keywords, themes
            FROM document_metadata
            WHERE user_id = :user_id AND file_id = ANY(:file_ids)
        """)
        async with _pg_session_factory() as session:
            result = await session.execute(sql, {"user_id": user_id, "file_ids": file_ids})
            for row in result.fetchall():
                meta_map[row.file_id] = {
                    "summary": row.summary or "",
                    "category": row.category or "",
                    "content_type": row.content_type or "",
                    "keywords": row.keywords or [],
                    "themes": row.themes or [],
                }

    # Combine MongoDB + PostgreSQL data
    documents = []
    total_chunks = 0
    embedded_count = 0

    for doc in mongo_docs:
        file_id = doc.get("fileId", "")
        meta = meta_map.get(file_id, {})
        chunk_count = doc.get("chunkCount", 0)
        total_chunks += chunk_count

        if doc.get("status") == "embedded":
            embedded_count += 1

        documents.append({
            "id": str(doc["_id"]),
            "fileId": file_id,
            "fileName": doc.get("fileName", ""),
            "filePath": doc.get("filePath", ""),
            "provider": doc.get("provider", ""),
            "mimeType": doc.get("mimeType", ""),
            "fileSize": doc.get("fileSize", 0),
            "status": doc.get("status", ""),
            "chunkCount": chunk_count,
            "webUrl": doc.get("webUrl"),
            "error": doc.get("error"),
            # Enrichment metadata from PostgreSQL
            "summary": meta.get("summary", ""),
            "category": meta.get("category", ""),
            "contentType": meta.get("content_type", ""),
            "keywords": meta.get("keywords", []),
            "themes": meta.get("themes", []),
        })

    return {
        "documents": documents,
        "summary": {
            "total": len(documents),
            "embedded": embedded_count,
            "chunks": total_chunks,
        },
    }
