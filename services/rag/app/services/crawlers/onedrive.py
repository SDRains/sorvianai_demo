"""OneDrive recursive crawler.

Mirrors API patterns in src/lib/onedrive.ts but adds:
  - Recursive folder traversal (BFS)
  - File content download via MS Graph
"""

import logging
from collections import deque
from datetime import datetime, timezone
from typing import AsyncGenerator

import httpx

from app.services.crawlers.base import BaseCrawler, DiscoveredFile
from app.services.token_service import get_valid_access_token

logger = logging.getLogger(__name__)

GRAPH_BASE = "https://graph.microsoft.com/v1.0"


class OneDriveCrawler(BaseCrawler):
    provider = "onedrive"

    async def crawl(self, user_id: str) -> AsyncGenerator[DiscoveredFile, None]:
        """BFS traversal of entire OneDrive."""
        # Queue of (item_id, path_prefix) — 'root' is a special MS Graph alias
        queue: deque[tuple[str, str]] = deque([("root", "")])

        async with httpx.AsyncClient(timeout=30.0) as client:
            while queue:
                item_id, path_prefix = queue.popleft()
                next_url = None

                while True:
                    access_token = await get_valid_access_token(user_id, self.provider)

                    if next_url:
                        url = next_url
                    elif item_id == "root":
                        url = (
                            f"{GRAPH_BASE}/me/drive/root/children"
                            "?$top=200&$orderby=name"
                            "&$select=id,name,lastModifiedDateTime,size,webUrl,folder,file"
                        )
                    else:
                        url = (
                            f"{GRAPH_BASE}/me/drive/items/{item_id}/children"
                            "?$top=200&$orderby=name"
                            "&$select=id,name,lastModifiedDateTime,size,webUrl,folder,file"
                        )

                    resp = await client.get(
                        url,
                        headers={"Authorization": f"Bearer {access_token}"},
                    )

                    if resp.status_code != 200:
                        logger.error(f"OneDrive API error: {resp.text}")
                        break

                    data = resp.json()

                    for item in data.get("value", []):
                        is_folder = "folder" in item
                        name = item["name"]
                        full_path = f"{path_prefix}/{name}"
                        mime_type = (
                            item.get("file", {}).get("mimeType", "unknown")
                            if not is_folder
                            else "folder"
                        )

                        try:
                            modified = datetime.fromisoformat(
                                item["lastModifiedDateTime"].replace("Z", "+00:00")
                            )
                        except (ValueError, KeyError):
                            modified = datetime.now(timezone.utc)

                        yield DiscoveredFile(
                            file_id=item["id"],
                            file_name=name,
                            file_path=full_path,
                            mime_type=mime_type,
                            file_size=item.get("size", 0) or 0,
                            modified_at=modified,
                            web_url=item.get("webUrl"),
                            parent_id=item_id if item_id != "root" else None,
                            is_folder=is_folder,
                        )

                        if is_folder:
                            queue.append((item["id"], full_path))

                    next_url = data.get("@odata.nextLink")
                    if not next_url:
                        break

    async def download(self, user_id: str, file_id: str, mime_type: str) -> bytes:
        """Download file content via MS Graph."""
        access_token = await get_valid_access_token(user_id, self.provider)

        async with httpx.AsyncClient(timeout=120.0, follow_redirects=True) as client:
            url = f"{GRAPH_BASE}/me/drive/items/{file_id}/content"
            resp = await client.get(
                url,
                headers={"Authorization": f"Bearer {access_token}"},
            )

            if resp.status_code != 200:
                raise RuntimeError(
                    f"OneDrive download failed for {file_id}: {resp.status_code} {resp.text[:200]}"
                )

            return resp.content
