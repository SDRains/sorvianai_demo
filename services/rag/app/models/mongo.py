"""MongoDB document schemas for the crawl pipeline.

These collections are shared with the Next.js app. The Connection collection
is read-only here (managed by Next.js OAuth flows). CrawlJob and CrawlDocument
are written by the Python service and read by both.
"""

from datetime import datetime, timezone
from enum import Enum

from bson import ObjectId


# ─── Enums ───────────────────────────────────────────────────


class CrawlStatus(str, Enum):
    PENDING = "pending"
    CRAWLING = "crawling"
    PARSING = "parsing"
    ENRICHING = "enriching"
    EMBEDDING = "embedding"
    COMPLETED = "completed"
    FAILED = "failed"


class DocumentStatus(str, Enum):
    DISCOVERED = "discovered"
    DOWNLOADED = "downloaded"
    PARSED = "parsed"
    ENRICHED = "enriched"
    EMBEDDED = "embedded"
    SKIPPED = "skipped"
    FAILED = "failed"


class Provider(str, Enum):
    GOOGLE_DRIVE = "google-drive"
    ONEDRIVE = "onedrive"
    SHAREPOINT = "sharepoint"


# ─── Helper ──────────────────────────────────────────────────


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


# ─── CrawlJob ───────────────────────────────────────────────


def new_crawl_job(user_id: str, providers: list[str]) -> dict:
    """Create a new CrawlJob document ready for MongoDB insertion."""
    return {
        "userId": ObjectId(user_id),
        "status": CrawlStatus.PENDING,
        "providers": providers,
        "progress": {
            "totalFiles": 0,
            "discoveredFiles": 0,
            "parsedFiles": 0,
            "embeddedFiles": 0,
            "failedFiles": 0,
            "currentStep": "crawling",
        },
        "error": None,
        "startedAt": utcnow(),
        "completedAt": None,
        "createdAt": utcnow(),
    }


# ─── CrawlDocument ──────────────────────────────────────────


def new_crawl_document(
    job_id: str,
    user_id: str,
    provider: str,
    file_id: str,
    file_name: str,
    file_path: str,
    mime_type: str,
    file_size: int,
    modified_at: datetime,
    web_url: str | None,
    parent_id: str | None,
    is_folder: bool,
) -> dict:
    """Create a new CrawlDocument ready for MongoDB insertion."""
    return {
        "jobId": ObjectId(job_id),
        "userId": ObjectId(user_id),
        "provider": provider,
        "fileId": file_id,
        "fileName": file_name,
        "filePath": file_path,
        "mimeType": mime_type,
        "fileSize": file_size,
        "modifiedAt": modified_at,
        "webUrl": web_url,
        "parentId": parent_id,
        "isFolder": is_folder,
        "status": DocumentStatus.DISCOVERED,
        "error": None,
        "chunkCount": 0,
        "createdAt": utcnow(),
    }


# ─── Collection Names ───────────────────────────────────────

CONNECTIONS_COLLECTION = "connections"
CRAWL_JOBS_COLLECTION = "crawljobs"
CRAWL_DOCUMENTS_COLLECTION = "crawldocuments"
