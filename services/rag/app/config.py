from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # MongoDB (shared with Next.js app)
    mongodb_uri: str = "mongodb://localhost:27017/sorvian"

    # PostgreSQL + pgvector
    postgres_uri: str = "postgresql+asyncpg://localhost:5432/sorvian_vectors"

    # Ollama
    ollama_base_url: str = "http://localhost:11434"
    ollama_embed_model: str = "nomic-embed-text"
    ollama_chat_model: str = "llama3.2"

    # Chunking
    chunk_size: int = 512
    chunk_overlap: int = 100

    # Crawl concurrency
    max_concurrent_downloads: int = 5

    # OAuth credentials (shared with Next.js - read from same .env)
    google_client_id: str = ""
    google_client_secret: str = ""
    microsoft_client_id: str = ""
    microsoft_client_secret: str = ""

    # CORS
    nextjs_base_url: str = "http://localhost:3002"

    model_config = {"env_file": "../../.env.local", "extra": "ignore"}


settings = Settings()
