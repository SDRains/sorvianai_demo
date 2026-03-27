from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.config import settings

# ─── MongoDB ─────────────────────────────────────────────────

_mongo_client: AsyncIOMotorClient | None = None
_mongo_db: AsyncIOMotorDatabase | None = None


def get_mongo_db() -> AsyncIOMotorDatabase:
    global _mongo_client, _mongo_db
    if _mongo_db is None:
        _mongo_client = AsyncIOMotorClient(settings.mongodb_uri)
        db_name = settings.mongodb_uri.rsplit("/", 1)[-1].split("?")[0]
        _mongo_db = _mongo_client[db_name]
    return _mongo_db


async def close_mongo():
    global _mongo_client, _mongo_db
    if _mongo_client:
        _mongo_client.close()
        _mongo_client = None
        _mongo_db = None


# ─── PostgreSQL ──────────────────────────────────────────────

_pg_engine = create_async_engine(settings.postgres_uri, pool_size=10, max_overflow=20)
_pg_session_factory = async_sessionmaker(_pg_engine, expire_on_commit=False)


async def get_pg_session() -> AsyncSession:
    async with _pg_session_factory() as session:
        yield session


async def init_pg():
    """Create tables if they don't exist."""
    from app.models.pgvector import Base

    async with _pg_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def close_pg():
    await _pg_engine.dispose()
