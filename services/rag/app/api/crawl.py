"""Crawl API endpoints.

POST /crawl/start  — Start a new crawl job for a user
GET  /crawl/{job_id}/status — Get crawl job progress
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.tasks.crawl_task import get_crawl_status, start_crawl

router = APIRouter(prefix="/crawl", tags=["crawl"])


class CrawlStartRequest(BaseModel):
    user_id: str


class CrawlStartResponse(BaseModel):
    job_id: str
    status: str


@router.post("/start", response_model=CrawlStartResponse)
async def start_crawl_endpoint(request: CrawlStartRequest):
    """Start a new knowledge base crawl for the given user."""
    try:
        job_id = await start_crawl(request.user_id)
        return CrawlStartResponse(job_id=job_id, status="pending")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{job_id}/status")
async def get_status_endpoint(job_id: str):
    """Get the current status and progress of a crawl job."""
    status = await get_crawl_status(job_id)
    if not status:
        raise HTTPException(status_code=404, detail="Crawl job not found")
    return status
