"""Google Drive recursive crawler.

Mirrors the API patterns in src/lib/google-drive.ts but adds:
  - Recursive folder traversal (BFS)
  - File content download
  - Google Workspace file export (Docs→PDF, Sheets→CSV, Slides→PDF)
"""

import logging
from collections import deque
from datetime import datetime, timezone
from typing import AsyncGenerator

import httpx

from app.services.crawlers.base import BaseCrawler, DiscoveredFile
from app.services.token_service import get_valid_access_token

logger = logging.getLogger(__name__)

DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files"
FOLDER_MIME = "application/vnd.google-apps.folder"

# Google Workspace mimeTypes and their export targets
_EXPORT_MAP = {
    "application/vnd.google-apps.document": "application/pdf",
    "application/vnd.google-apps.spreadsheet": "text/csv",
    "application/vnd.google-apps.presentation": "application/pdf",
    "application/vnd.google-apps.drawing": "application/pdf",
}

# File types we can meaningfully extract text from
_SUPPORTED_MIMES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/msword",
    "application/vnd.ms-excel",
    "application/vnd.ms-powerpoint",
    "text/plain",
    "text/csv",
    "text/markdown",
    "text/html",
    "application/rtf",
    "application/json",
}


def _is_processable(mime_type: str) -> bool:
    """Check if a file's mime type is something we can extract text from."""
    return mime_type in _SUPPORTED_MIMES or mime_type in _EXPORT_MAP


class GoogleDriveCrawler(BaseCrawler):
    provider = "google-drive"

    async def crawl(self, user_id: str) -> AsyncGenerator[DiscoveredFile, None]:
        """BFS traversal of entire Google Drive."""
        # Queue of (folder_id, path_prefix) pairs
        queue: deque[tuple[str, str]] = deque([("root", "")])

        async with httpx.AsyncClient(timeout=30.0) as client:
            while queue:
                folder_id, path_prefix = queue.popleft()
                page_token = None

                while True:
                    access_token = await get_valid_access_token(user_id, self.provider)

                    params = {
                        "q": f"'{folder_id}' in parents and trashed = false",
                        "fields": "nextPageToken, files(id, name, mimeType, modifiedTime, size, webViewLink, parents)",
                        "orderBy": "folder,name",
                        "pageSize": "100",
                    }
                    if page_token:
                        params["pageToken"] = page_token

                    resp = await client.get(
                        DRIVE_FILES_URL,
                        params=params,
                        headers={"Authorization": f"Bearer {access_token}"},
                    )

                    if resp.status_code != 200:
                        logger.error(f"Drive API error: {resp.text}")
                        break

                    data = resp.json()

                    for f in data.get("files", []):
                        is_folder = f["mimeType"] == FOLDER_MIME
                        name = f["name"]
                        full_path = f"{path_prefix}/{name}"
                        size = int(f.get("size", 0)) if f.get("size") else 0

                        try:
                            modified = datetime.fromisoformat(
                                f["modifiedTime"].replace("Z", "+00:00")
                            )
                        except (ValueError, KeyError):
                            modified = datetime.now(timezone.utc)

                        yield DiscoveredFile(
                            file_id=f["id"],
                            file_name=name,
                            file_path=full_path,
                            mime_type=f["mimeType"],
                            file_size=size,
                            modified_at=modified,
                            web_url=f.get("webViewLink"),
                            parent_id=folder_id if folder_id != "root" else None,
                            is_folder=is_folder,
                        )

                        if is_folder:
                            queue.append((f["id"], full_path))

                    page_token = data.get("nextPageToken")
                    if not page_token:
                        break

    async def download(self, user_id: str, file_id: str, mime_type: str) -> bytes:
        """Download file content. Exports Google Workspace files."""
        access_token = await get_valid_access_token(user_id, self.provider)

        async with httpx.AsyncClient(timeout=120.0, follow_redirects=True) as client:
            if mime_type in _EXPORT_MAP:
                export_mime = _EXPORT_MAP[mime_type]
                url = f"{DRIVE_FILES_URL}/{file_id}/export"
                resp = await client.get(
                    url,
                    params={"mimeType": export_mime},
                    headers={"Authorization": f"Bearer {access_token}"},
                )
            else:
                url = f"{DRIVE_FILES_URL}/{file_id}"
                resp = await client.get(
                    url,
                    params={"alt": "media"},
                    headers={"Authorization": f"Bearer {access_token}"},
                )

            if resp.status_code != 200:
                raise RuntimeError(
                    f"Google Drive download failed for {file_id}: {resp.status_code} {resp.text[:200]}"
                )

            return resp.content
