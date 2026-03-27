"""Background crawl orchestration.

Pipeline: crawl -> parse -> enrich -> embed
Updates CrawlJob progress in MongoDB so the frontend can poll for status.
"""

import asyncio
import logging

from bson import ObjectId
from sqlalchemy import text as sa_text

from app.config import settings
from app.dependencies import _pg_session_factory, get_mongo_db
from app.models.mongo import (
    CRAWL_DOCUMENTS_COLLECTION,
    CRAWL_JOBS_COLLECTION,
    CrawlStatus,
    DocumentStatus,
    new_crawl_document,
    new_crawl_job,
    utcnow,
)
from app.models.pgvector import DocumentChunk, DocumentMeta
from app.services.chunker import chunk_document, chunk_text
from app.services.crawlers.base import BaseCrawler
from app.services.crawlers.google_drive import GoogleDriveCrawler
from app.services.crawlers.onedrive import OneDriveCrawler
from app.services.crawlers.sharepoint import SharePointCrawler
from app.services.embedder import embed_texts
from app.services.enricher import extract_document_metadata
from app.services.parser import ParsedDocument, ParsedElement, parse_document
from app.services.token_service import get_connected_providers

logger = logging.getLogger(__name__)

_CRAWLERS: dict[str, BaseCrawler] = {
    "google-drive": GoogleDriveCrawler(),
    "onedrive": OneDriveCrawler(),
    "sharepoint": SharePointCrawler(),
}

_GOOGLE_WORKSPACE_MIMES = {
    "application/vnd.google-apps.document",
    "application/vnd.google-apps.spreadsheet",
    "application/vnd.google-apps.presentation",
    "application/vnd.google-apps.drawing",
}

_SKIP_MIMES = {
    "application/vnd.google-apps.folder",
    "application/vnd.google-apps.form",
    "application/vnd.google-apps.map",
    "application/vnd.google-apps.site",
    "application/vnd.google-apps.shortcut",
    "folder",
}

_MAX_FILE_SIZE = 50 * 1024 * 1024


async def start_crawl(user_id: str) -> str:
    db = get_mongo_db()
    providers = await get_connected_providers(user_id)
    if not providers:
        raise ValueError("No storage providers connected")
    job_doc = new_crawl_job(user_id, providers)
    result = await db[CRAWL_JOBS_COLLECTION].insert_one(job_doc)
    job_id = str(result.inserted_id)
    asyncio.create_task(_run_crawl_pipeline(user_id, job_id, providers))
    return job_id


async def get_crawl_status(job_id: str) -> dict | None:
    db = get_mongo_db()
    job = await db[CRAWL_JOBS_COLLECTION].find_one({"_id": ObjectId(job_id)})
    if not job:
        return None
    return {
        "id": str(job["_id"]),
        "status": job["status"],
        "providers": job["providers"],
        "progress": job["progress"],
        "error": job.get("error"),
        "startedAt": job["startedAt"].isoformat() if job.get("startedAt") else None,
        "completedAt": job["completedAt"].isoformat() if job.get("completedAt") else None,
    }


async def _update_job(job_id: str, **updates):
    db = get_mongo_db()
    await db[CRAWL_JOBS_COLLECTION].update_one(
        {"_id": ObjectId(job_id)}, {"$set": updates}
    )


async def _increment_progress(job_id: str, field: str, amount: int = 1):
    db = get_mongo_db()
    await db[CRAWL_JOBS_COLLECTION].update_one(
        {"_id": ObjectId(job_id)}, {"$inc": {f"progress.{field}": amount}}
    )


# ─── Main Pipeline ───────────────────────────────────────────


async def _run_crawl_pipeline(user_id: str, job_id: str, providers: list[str]):
    db = get_mongo_db()

    try:
        # ── Phase 1: Crawl ───────────────────────────────────
        await _update_job(
            job_id, status=CrawlStatus.CRAWLING,
            **{"progress.currentStep": "crawling"},
        )

        for provider in providers:
            crawler = _CRAWLERS.get(provider)
            if not crawler:
                continue

            logger.info(f"Crawling {provider} for user {user_id}")
            try:
                async for discovered in crawler.crawl(user_id):
                    doc = new_crawl_document(
                        job_id=job_id, user_id=user_id, provider=provider,
                        file_id=discovered.file_id, file_name=discovered.file_name,
                        file_path=discovered.file_path, mime_type=discovered.mime_type,
                        file_size=discovered.file_size, modified_at=discovered.modified_at,
                        web_url=discovered.web_url, parent_id=discovered.parent_id,
                        is_folder=discovered.is_folder,
                    )
                    await db[CRAWL_DOCUMENTS_COLLECTION].insert_one(doc)
                    await _increment_progress(job_id, "discoveredFiles")
            except Exception as e:
                logger.error(f"Error crawling {provider}: {e}")
                await _increment_progress(job_id, "failedFiles")

        total = await db[CRAWL_DOCUMENTS_COLLECTION].count_documents({
            "jobId": ObjectId(job_id), "isFolder": False,
            "mimeType": {"$nin": list(_SKIP_MIMES)},
        })
        await _update_job(job_id, **{"progress.totalFiles": total})

        # ── Phase 2: Parse ───────────────────────────────────
        await _update_job(
            job_id, status=CrawlStatus.PARSING,
            **{"progress.currentStep": "parsing"},
        )

        semaphore = asyncio.Semaphore(settings.max_concurrent_downloads)
        cursor = db[CRAWL_DOCUMENTS_COLLECTION].find({
            "jobId": ObjectId(job_id), "isFolder": False,
            "mimeType": {"$nin": list(_SKIP_MIMES)},
        })

        parse_tasks = []
        async for doc in cursor:
            parse_tasks.append(
                _parse_single_document(semaphore, user_id, job_id, doc, _CRAWLERS)
            )

        batch_size = 20
        for i in range(0, len(parse_tasks), batch_size):
            await asyncio.gather(*parse_tasks[i:i + batch_size], return_exceptions=True)

        # ── Phase 2.5: Enrich ────────────────────────────────
        await _update_job(
            job_id, status=CrawlStatus.ENRICHING,
            **{"progress.currentStep": "enriching"},
        )

        await _enrich_all_parsed_documents(user_id, job_id)

        # ── Phase 3: Embed ───────────────────────────────────
        await _update_job(
            job_id, status=CrawlStatus.EMBEDDING,
            **{"progress.currentStep": "embedding"},
        )

        await _embed_all_enriched_documents(user_id, job_id)

        # ── Done ─────────────────────────────────────────────
        await _update_job(
            job_id, status=CrawlStatus.COMPLETED, completedAt=utcnow(),
        )
        logger.info(f"Crawl job {job_id} completed successfully")

    except Exception as e:
        logger.exception(f"Crawl pipeline failed: {e}")
        await _update_job(
            job_id, status=CrawlStatus.FAILED, error=str(e), completedAt=utcnow(),
        )


# ─── Parse Single Document ───────────────────────────────────


async def _parse_single_document(
    semaphore: asyncio.Semaphore, user_id: str, job_id: str,
    doc: dict, crawlers: dict[str, BaseCrawler],
):
    db = get_mongo_db()
    doc_id = doc["_id"]
    provider = doc["provider"]
    file_id = doc["fileId"]
    file_name = doc["fileName"]
    mime_type = doc["mimeType"]
    file_size = doc.get("fileSize", 0)

    if file_size > _MAX_FILE_SIZE and mime_type not in _GOOGLE_WORKSPACE_MIMES:
        await db[CRAWL_DOCUMENTS_COLLECTION].update_one(
            {"_id": doc_id},
            {"$set": {"status": DocumentStatus.SKIPPED, "error": "File too large"}},
        )
        return

    crawler = crawlers.get(provider)
    if not crawler:
        return

    async with semaphore:
        try:
            content = await crawler.download(user_id, file_id, mime_type)
            await db[CRAWL_DOCUMENTS_COLLECTION].update_one(
                {"_id": doc_id}, {"$set": {"status": DocumentStatus.DOWNLOADED}}
            )

            parsed_doc = await parse_document(content, mime_type, file_name)
            if not parsed_doc or not parsed_doc.full_text.strip():
                await db[CRAWL_DOCUMENTS_COLLECTION].update_one(
                    {"_id": doc_id},
                    {"$set": {"status": DocumentStatus.SKIPPED, "error": "No text content extracted"}},
                )
                return

            # Store full text + elements for enrichment/chunking phases
            elements_data = [
                {"text": el.text, "type": el.element_type, "meta": el.metadata}
                for el in parsed_doc.elements
            ]

            await db[CRAWL_DOCUMENTS_COLLECTION].update_one(
                {"_id": doc_id},
                {"$set": {
                    "status": DocumentStatus.PARSED,
                    "_full_text": parsed_doc.full_text,
                    "_elements": elements_data,
                }},
            )
            await _increment_progress(job_id, "parsedFiles")

        except Exception as e:
            logger.error(f"Failed to parse {file_name}: {e}")
            await db[CRAWL_DOCUMENTS_COLLECTION].update_one(
                {"_id": doc_id},
                {"$set": {"status": DocumentStatus.FAILED, "error": str(e)[:500]}},
            )
            await _increment_progress(job_id, "failedFiles")


# ─── Enrich All Parsed Documents ─────────────────────────────


async def _enrich_all_parsed_documents(user_id: str, job_id: str):
    """Run LLM metadata extraction on all parsed documents."""
    db = get_mongo_db()

    cursor = db[CRAWL_DOCUMENTS_COLLECTION].find(
        {"jobId": ObjectId(job_id), "status": DocumentStatus.PARSED}
    )

    docs = []
    async for doc in cursor:
        docs.append(doc)

    for doc in docs:
        file_name = doc.get("fileName", "unknown")
        full_text = doc.get("_full_text", "")

        if not full_text:
            # No text to enrich — mark as enriched anyway so embedding proceeds
            await db[CRAWL_DOCUMENTS_COLLECTION].update_one(
                {"_id": doc["_id"]}, {"$set": {"status": DocumentStatus.ENRICHED}}
            )
            continue

        try:
            metadata = await extract_document_metadata(
                text=full_text,
                file_name=file_name,
                mime_type=doc.get("mimeType", ""),
            )

            # Store document-level metadata in PostgreSQL
            async with _pg_session_factory() as session:
                doc_meta = DocumentMeta(
                    user_id=str(doc["userId"]),
                    job_id=job_id,
                    provider=doc["provider"],
                    file_id=doc["fileId"],
                    file_name=doc["fileName"],
                    file_path=doc["filePath"],
                    mime_type=doc.get("mimeType"),
                    summary=metadata.summary,
                    category=metadata.category,
                    content_type=metadata.content_type,
                    keywords=metadata.keywords,
                    themes=metadata.themes,
                    entities=metadata.entities,
                )
                session.add(doc_meta)
                await session.commit()

                # Populate search_vector
                await session.execute(sa_text("""
                    UPDATE document_metadata
                    SET search_vector = to_tsvector('english',
                        COALESCE(summary, '') || ' ' ||
                        COALESCE(file_name, '') || ' ' ||
                        COALESCE(
                            array_to_string(ARRAY(
                                SELECT jsonb_array_elements_text(keywords)
                            ), ' '),
                            ''
                        ) || ' ' ||
                        COALESCE(
                            array_to_string(ARRAY(
                                SELECT jsonb_array_elements_text(themes)
                            ), ' '),
                            ''
                        )
                    )
                    WHERE file_id = :file_id
                """), {"file_id": doc["fileId"]})
                await session.commit()

            logger.info(f"Enriched {file_name}: category={metadata.category}, {len(metadata.keywords)} keywords")

            await db[CRAWL_DOCUMENTS_COLLECTION].update_one(
                {"_id": doc["_id"]},
                {"$set": {"status": DocumentStatus.ENRICHED}},
            )

        except Exception as e:
            logger.error(f"Enrichment failed for {file_name}: {e}")
            # Don't block pipeline — mark as enriched so embedding proceeds
            await db[CRAWL_DOCUMENTS_COLLECTION].update_one(
                {"_id": doc["_id"]},
                {"$set": {"status": DocumentStatus.ENRICHED}},
            )


# ─── Embed All Enriched Documents ────────────────────────────


async def _embed_all_enriched_documents(user_id: str, job_id: str):
    """Generate embeddings for all enriched documents and store in pgvector."""
    db = get_mongo_db()

    cursor = db[CRAWL_DOCUMENTS_COLLECTION].find(
        {"jobId": ObjectId(job_id), "status": DocumentStatus.ENRICHED}
    )

    docs = []
    async for doc in cursor:
        docs.append(doc)

    if not docs:
        logger.info("No enriched documents to embed")
        return

    for doc in docs:
        doc_name = doc.get("fileName", "unknown")
        elements_data = doc.get("_elements", [])
        full_text = doc.get("_full_text", "")

        if not full_text:
            continue

        try:
            # Reconstruct ParsedDocument from stored elements
            elements = [
                ParsedElement(
                    text=e["text"],
                    element_type=e["type"],
                    metadata=e.get("meta", {}),
                )
                for e in elements_data
            ]
            parsed_doc = ParsedDocument(elements=elements, full_text=full_text)

            # Use structure-aware chunking
            chunks = chunk_document(parsed_doc)
            if not chunks:
                chunks = chunk_text(full_text)

            if not chunks:
                continue

            # Embed
            chunk_texts = [c.content for c in chunks]
            embeddings = await embed_texts(chunk_texts)

            # Store in pgvector with section context
            async with _pg_session_factory() as session:
                for chunk, embedding in zip(chunks, embeddings):
                    pg_chunk = DocumentChunk(
                        user_id=str(doc["userId"]),
                        job_id=job_id,
                        provider=doc["provider"],
                        file_id=doc["fileId"],
                        file_name=doc["fileName"],
                        file_path=doc["filePath"],
                        web_url=doc.get("webUrl"),
                        chunk_index=chunk.chunk_index,
                        content=chunk.content,
                        embedding=embedding,
                        section_title=chunk.metadata.get("section_title", ""),
                        position_context=chunk.metadata.get("position_context", ""),
                        metadata_={
                            "mimeType": doc.get("mimeType"),
                            "fileSize": doc.get("fileSize"),
                        },
                    )
                    session.add(pg_chunk)

                await session.commit()

            # Clean up temp data
            await db[CRAWL_DOCUMENTS_COLLECTION].update_one(
                {"_id": doc["_id"]},
                {
                    "$set": {"status": DocumentStatus.EMBEDDED, "chunkCount": len(chunks)},
                    "$unset": {"_full_text": "", "_elements": ""},
                },
            )
            await _increment_progress(job_id, "embeddedFiles")

        except Exception as e:
            logger.error(f"Embedding failed for {doc_name}: {e}")
            await db[CRAWL_DOCUMENTS_COLLECTION].update_one(
                {"_id": doc["_id"]},
                {
                    "$set": {"status": DocumentStatus.FAILED, "error": f"Embedding failed: {str(e)[:300]}"},
                    "$unset": {"_full_text": "", "_elements": ""},
                },
            )
            await _increment_progress(job_id, "failedFiles")
