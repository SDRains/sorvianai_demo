"""Document content extraction using the unstructured library.

Handles PDF, DOCX, PPTX, XLSX, TXT, HTML, CSV, and other common formats.
Google Workspace files are expected to be pre-exported by the crawler
(Docs->PDF, Sheets->CSV, Slides->PDF).

Returns ParsedDocument with structural elements preserved (headings, tables, etc.)
instead of flattening everything to plain text.
"""

import logging
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

logger = logging.getLogger(__name__)


# ─── Data Classes ────────────────────────────────────────────


@dataclass
class ParsedElement:
    """A single structural element from a parsed document."""

    text: str
    element_type: str  # "Title", "NarrativeText", "ListItem", "Table", etc.
    metadata: dict = field(default_factory=dict)


@dataclass
class ParsedDocument:
    """Structured parse result preserving element types and hierarchy."""

    elements: list[ParsedElement]
    full_text: str  # Concatenated text for enrichment + backward compatibility

    @staticmethod
    def from_elements(elements: list[ParsedElement]) -> "ParsedDocument":
        text_parts = [el.text for el in elements if el.text.strip()]
        return ParsedDocument(
            elements=elements,
            full_text="\n\n".join(text_parts),
        )


# ─── Mime Type Mappings ──────────────────────────────────────

_MIME_TO_PARTITION = {
    "application/pdf": "partition_pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "partition_docx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "partition_xlsx",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "partition_pptx",
    "application/msword": "partition_doc",
    "application/vnd.ms-excel": "partition_xlsx",
    "application/vnd.ms-powerpoint": "partition_pptx",
    "text/html": "partition_html",
    "application/rtf": "partition_rtf",
    # Google Workspace types — the crawler exports these before we receive the bytes:
    "application/vnd.google-apps.document": "partition_pdf",
    "application/vnd.google-apps.presentation": "partition_pdf",
    "application/vnd.google-apps.drawing": "partition_pdf",
}

_PLAIN_TEXT_MIMES = {
    "text/plain",
    "text/csv",
    "text/markdown",
    "application/json",
    "text/xml",
    "application/xml",
    # Google Sheets — the crawler exports these as CSV
    "application/vnd.google-apps.spreadsheet",
}

_EXT_TO_PARTITION = {
    ".pdf": "partition_pdf",
    ".docx": "partition_docx",
    ".doc": "partition_doc",
    ".xlsx": "partition_xlsx",
    ".xls": "partition_xlsx",
    ".pptx": "partition_pptx",
    ".ppt": "partition_pptx",
    ".html": "partition_html",
    ".htm": "partition_html",
    ".rtf": "partition_rtf",
}


def _get_suffix_for_mime(mime_type: str, file_name: str) -> str:
    """Determine file extension for temp file."""
    ext = Path(file_name).suffix.lower()
    if ext:
        return ext

    mime_to_ext = {
        "application/pdf": ".pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
        "text/html": ".html",
        "text/csv": ".csv",
        "text/plain": ".txt",
        "application/vnd.google-apps.document": ".pdf",
        "application/vnd.google-apps.presentation": ".pdf",
        "application/vnd.google-apps.drawing": ".pdf",
        "application/vnd.google-apps.spreadsheet": ".csv",
    }
    return mime_to_ext.get(mime_type, ".bin")


# ─── Main Parse Function ────────────────────────────────────


async def parse_document(
    content: bytes, mime_type: str, file_name: str
) -> ParsedDocument | None:
    """Extract text content from a document, preserving structural elements.

    Returns a ParsedDocument with typed elements, or None if unsupported.
    """
    # Plain text files — return as single narrative element
    if mime_type in _PLAIN_TEXT_MIMES:
        try:
            decoded = content.decode("utf-8")
        except UnicodeDecodeError:
            try:
                decoded = content.decode("latin-1")
            except Exception:
                logger.warning(f"Could not decode text file: {file_name}")
                return None

        if not decoded or not decoded.strip():
            return None

        return ParsedDocument(
            elements=[ParsedElement(text=decoded, element_type="NarrativeText")],
            full_text=decoded,
        )

    # Determine partition function
    partition_fn_name = _MIME_TO_PARTITION.get(mime_type)
    if not partition_fn_name:
        ext = Path(file_name).suffix.lower()
        partition_fn_name = _EXT_TO_PARTITION.get(ext)

    if not partition_fn_name:
        logger.info(f"Unsupported file type {mime_type} for {file_name}, skipping")
        return None

    suffix = _get_suffix_for_mime(mime_type, file_name)
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        import unstructured.partition.auto as auto_partition

        raw_elements = auto_partition.partition(filename=tmp_path)

        parsed_elements = []
        for el in raw_elements:
            if not hasattr(el, "text") or not el.text:
                continue

            el_type = type(el).__name__
            el_meta = {}

            if hasattr(el, "metadata"):
                meta = el.metadata
                if hasattr(meta, "page_number") and meta.page_number:
                    el_meta["page_number"] = meta.page_number
                if hasattr(meta, "category_depth") and meta.category_depth:
                    el_meta["heading_level"] = meta.category_depth

            parsed_elements.append(
                ParsedElement(
                    text=el.text,
                    element_type=el_type,
                    metadata=el_meta,
                )
            )

        if not parsed_elements:
            return None

        return ParsedDocument.from_elements(parsed_elements)

    except Exception as e:
        logger.error(f"Failed to parse {file_name} ({mime_type}): {e}")
        return None
    finally:
        if tmp_path:
            try:
                Path(tmp_path).unlink(missing_ok=True)
            except Exception:
                pass
