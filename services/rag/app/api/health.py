from fastapi import APIRouter

from app.dependencies import get_mongo_db

router = APIRouter()


@router.get("/health")
async def health_check():
    """Check service health and database connectivity."""
    status = {"service": "ok", "mongodb": "unknown", "postgresql": "unknown"}

    # Check MongoDB
    try:
        db = get_mongo_db()
        await db.command("ping")
        status["mongodb"] = "ok"
    except Exception as e:
        status["mongodb"] = f"error: {e}"

    # Check PostgreSQL
    try:
        from sqlalchemy import text

        from app.dependencies import _pg_engine

        async with _pg_engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        status["postgresql"] = "ok"
    except Exception as e:
        status["postgresql"] = f"error: {e}"

    all_ok = all(v == "ok" for v in status.values())
    return {"status": "healthy" if all_ok else "degraded", "checks": status}
