"""Abstract base class for cloud storage crawlers."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime
from typing import AsyncGenerator


@dataclass
class DiscoveredFile:
    """Represents a file or folder found during crawling."""

    file_id: str
    file_name: str
    file_path: str  # reconstructed full path
    mime_type: str
    file_size: int
    modified_at: datetime
    web_url: str | None
    parent_id: str | None
    is_folder: bool


class BaseCrawler(ABC):
    """Interface that all cloud storage crawlers must implement."""

    provider: str

    @abstractmethod
    async def crawl(self, user_id: str) -> AsyncGenerator[DiscoveredFile, None]:
        """Recursively discover all files and folders.

        Yields DiscoveredFile objects for every item found.
        """
        ...

    @abstractmethod
    async def download(self, user_id: str, file_id: str, mime_type: str) -> bytes:
        """Download file content by ID.

        For Google Workspace files (Docs, Sheets, Slides), the crawler
        should handle exporting to a downloadable format.
        """
        ...
