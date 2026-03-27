"""Reads and refreshes OAuth tokens from the shared MongoDB Connection collection.

Mirrors the token management logic in the Next.js libs:
  - src/lib/google-drive.ts
  - src/lib/onedrive.ts
  - src/lib/sharepoint.ts
"""

import time

import httpx
from bson import ObjectId

from app.config import settings
from app.dependencies import get_mongo_db
from app.models.mongo import CONNECTIONS_COLLECTION

# Token refresh URLs per provider
_REFRESH_URLS = {
    "google-drive": "https://oauth2.googleapis.com/token",
    "onedrive": "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    "sharepoint": "https://login.microsoftonline.com/common/oauth2/v2.0/token",
}

# Scopes per provider (must match what Next.js requested)
_REFRESH_SCOPES = {
    "onedrive": "Files.Read offline_access",
    "sharepoint": "Sites.Read.All offline_access",
}

# 5-minute buffer before expiry, matching Node.js logic
_EXPIRY_BUFFER_MS = 5 * 60 * 1000


async def get_valid_access_token(user_id: str, provider: str) -> str:
    """Get a valid access token, refreshing if needed.

    Reads from the same MongoDB Connection collection that Next.js writes to.
    """
    db = get_mongo_db()
    collection = db[CONNECTIONS_COLLECTION]

    conn = await collection.find_one(
        {"userId": ObjectId(user_id), "provider": provider}
    )
    if not conn:
        raise ValueError(f"No {provider} connection found for user {user_id}")

    expires_at_ms = int(conn["expiresAt"].timestamp() * 1000)
    now_ms = int(time.time() * 1000)

    # Return existing token if still valid
    if expires_at_ms > now_ms + _EXPIRY_BUFFER_MS:
        return conn["accessToken"]

    # Token expired or expiring soon — refresh it
    return await _refresh_access_token(
        user_id=user_id,
        provider=provider,
        refresh_token=conn["refreshToken"],
    )


async def _refresh_access_token(
    user_id: str, provider: str, refresh_token: str
) -> str:
    """Refresh an OAuth token and update MongoDB."""
    refresh_url = _REFRESH_URLS[provider]

    # Build request body
    body = {
        "grant_type": "refresh_token",
        "refresh_token": refresh_token,
    }

    if provider == "google-drive":
        body["client_id"] = settings.google_client_id
        body["client_secret"] = settings.google_client_secret
    else:
        body["client_id"] = settings.microsoft_client_id
        body["client_secret"] = settings.microsoft_client_secret
        scope = _REFRESH_SCOPES.get(provider)
        if scope:
            body["scope"] = scope

    async with httpx.AsyncClient() as client:
        resp = await client.post(
            refresh_url,
            data=body,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )

    if resp.status_code != 200:
        raise RuntimeError(f"{provider} token refresh failed: {resp.text}")

    data = resp.json()
    new_access_token = data["access_token"]
    new_refresh_token = data.get("refresh_token", refresh_token)
    expires_in_s = data["expires_in"]

    from datetime import datetime, timezone

    new_expires_at = datetime.fromtimestamp(
        time.time() + expires_in_s, tz=timezone.utc
    )

    # Update MongoDB — same document format as Next.js
    db = get_mongo_db()
    await db[CONNECTIONS_COLLECTION].update_one(
        {"userId": ObjectId(user_id), "provider": provider},
        {
            "$set": {
                "accessToken": new_access_token,
                "refreshToken": new_refresh_token,
                "expiresAt": new_expires_at,
            }
        },
    )

    return new_access_token


async def get_connected_providers(user_id: str) -> list[str]:
    """Return list of connected storage providers for a user."""
    db = get_mongo_db()
    collection = db[CONNECTIONS_COLLECTION]

    storage_providers = ["google-drive", "onedrive", "sharepoint"]
    cursor = collection.find(
        {"userId": ObjectId(user_id), "provider": {"$in": storage_providers}},
        {"provider": 1},
    )

    providers = []
    async for doc in cursor:
        providers.append(doc["provider"])

    return providers
