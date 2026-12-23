from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.database import Base, engine
from app.core.rate_limit import SlidingWindowRateLimiter
from app.routers import ai, auth, databases, history, research
from app.services.flan_t5_service import flan_t5_service

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if settings.AUTO_LOAD_MODELS:
        flan_t5_service.load_model()
    yield


app = FastAPI(
    title="GraphQuery AI API",
    description="Enterprise AI-Powered Natural Language to Graph Database Query Platform — powered by FLAN-T5-Base LoRA Text2Cypher research.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    # Allow this project's Vercel production & preview deployments
    allow_origin_regex=r"^https://quergenrator[a-z0-9-]*\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(SlidingWindowRateLimiter)


@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "flan_t5_adapter_loaded": flan_t5_service.get_status()["adapter_loaded"],
    }


app.include_router(auth.router, prefix=settings.API_PREFIX)
app.include_router(databases.router, prefix=settings.API_PREFIX)
app.include_router(ai.router, prefix=settings.API_PREFIX)
app.include_router(history.router, prefix=settings.API_PREFIX)
app.include_router(research.router, prefix=settings.API_PREFIX)
