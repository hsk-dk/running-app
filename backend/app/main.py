from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import api_router
from app.api.errors import register_exception_handlers
from app.config import settings
from app.db import database_ok, init_db
from app.services import auto_sync, planning_service, user_service


@asynccontextmanager
async def lifespan(_: FastAPI):
    user_service.warn_about_proxy_trust()
    init_db()
    for user in user_service.list_users():
        planning_service.rebuild_activity_links(user.id)
    syncer = auto_sync.from_settings()
    syncer.start()  # does nothing when SYNC_INTERVAL_MINUTES is 0
    try:
        yield
    finally:
        syncer.stop()


app = FastAPI(title="Træning", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health():
    """For Docker, deploy/auto-update.sh and Uptime Kuma: ok only when the database can be read."""
    ok = database_ok()
    return JSONResponse({"ok": ok}, status_code=200 if ok else 503)


register_exception_handlers(app)
app.include_router(api_router)
