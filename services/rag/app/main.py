from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.crawl import router as crawl_router
from app.api.documents import router as documents_router
from app.api.health import router as health_router
from app.api.query import router as query_router
from app.config import settings
from app.dependencies import close_mongo, close_pg, init_pg


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    await init_pg()
    yield
    # Shutdown
    await close_mongo()
    await close_pg()


app = FastAPI(title="Sorvian RAG Service", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.nextjs_base_url],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Routers ─────────────────────────────────────────────────

app.include_router(health_router)
app.include_router(crawl_router)
app.include_router(documents_router)
app.include_router(query_router)
