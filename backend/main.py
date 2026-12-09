import asyncio
import contextlib
import logging
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from contextlib import asynccontextmanager
from backend.core.database import engine, Base
from backend.core.config import settings
from backend.core.seed import seed_data
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

# ── Import all models so SQLAlchemy registers them for table creation ──────────
import backend.users.models          # noqa: F401
import backend.auth.models           # noqa: F401
import backend.academics.models      # noqa: F401
import backend.coding.models         # noqa: F401
import backend.placements.models     # noqa: F401
import backend.wellness.models       # noqa: F401
import backend.productivity.models   # noqa: F401
import backend.finance.models        # noqa: F401
import backend.campus.models         # noqa: F401
import backend.workspaces.models     # noqa: F401
import backend.study.models          # noqa: F401
import backend.ai.models             # noqa: F401

from backend.api import router as api_router
from backend.notifications.service import reminder_worker

limiter = Limiter(key_func=get_remote_address)

logger = logging.getLogger("studentos.startup")

configured_origins = [origin.strip() for origin in settings.FRONTEND_URL.split(",") if origin.strip()]
allowed_origins = configured_origins or ["http://localhost:5173", "http://127.0.0.1:5173"]


async def initialize_database(app: FastAPI):
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            # Existing databases are not altered by create_all(). The avatar
            # is a base64 data URL, so widen the PostgreSQL column on startup.
            if conn.dialect.name == "postgresql":
                await conn.execute(text("ALTER TABLE users ALTER COLUMN avatar TYPE TEXT"))
        if settings.SEED_DEMO_DATA:
            await seed_data()
        app.state.db_ready = True
        app.state.db_error = None
        ready_event = getattr(app.state, "db_ready_event", None)
        if ready_event is not None:
            ready_event.set()
        logger.info("Database initialization complete")
    except Exception as exc:
        app.state.db_ready = False
        app.state.db_error = str(exc)
        logger.exception("Database initialization failed")


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.db_ready = False
    app.state.db_error = None
    app.state.db_ready_event = asyncio.Event()
    app.state.db_init_task = asyncio.create_task(initialize_database(app))
    app.state.reminder_task = asyncio.create_task(reminder_worker())
    yield

    db_task = getattr(app.state, "db_init_task", None)
    if db_task and not db_task.done():
        db_task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await db_task
    reminder_task = getattr(app.state, "reminder_task", None)
    if reminder_task and not reminder_task.done():
        reminder_task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await reminder_task
    await engine.dispose()


app = FastAPI(
    title="StudentOS API",
    description="AI-Powered Student Operating System",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

@app.middleware("http")
async def wait_for_database_initialization(request, call_next):
    # Keep the process and Render liveness probe responsive during startup,
    # while protecting real API routes from touching tables before PostgreSQL
    # initialization has finished.
    path = request.url.path
    if path.startswith("/api/v1/") and path not in {"/api/v1/health", "/api/v1/ready"}:
        ready_event = getattr(app.state, "db_ready_event", None)
        if ready_event is not None and not ready_event.is_set():
            if getattr(app.state, "db_error", None):
                return JSONResponse(
                    status_code=503,
                    content={"detail": "StudentOS database is unavailable. Please retry later."},
                )
            try:
                await asyncio.wait_for(ready_event.wait(), timeout=12)
            except asyncio.TimeoutError:
                return JSONResponse(
                    status_code=503,
                    content={"detail": "StudentOS database is still starting. Please retry shortly."},
                )
    return await call_next(request)


app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=bool(configured_origins),
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api/v1")


def require_database_ready() -> None:
    if not getattr(app.state, "db_ready", False):
        detail = getattr(app.state, "db_error", None) or "Database is still starting"
        raise HTTPException(status_code=503, detail=detail)


@app.get("/health")
@app.get("/api/v1/health")
async def health():
    # Liveness must stay responsive while PostgreSQL is initializing.
    # Use /ready for a database-aware readiness check.
    return {
        "status": "healthy",
        "version": "1.0.0",
        "database_ready": bool(getattr(app.state, "db_ready", False)),
    }


@app.get("/ready")
@app.get("/api/v1/ready")
async def ready():
    require_database_ready()
    return {"ready": True}
