"""
FastAPI application entrypoint for Quotation Intelligence System (QIN).
Configures middleware, CORS, lifespan startup, database bootstrap,
and routes.
"""
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Request, status, HTTPException, Response
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
import os

from app.core.config import settings
from app.core.logging import logger
from app.core.exceptions import AppException
from app.db.session import SessionLocal, get_engine, load_json_database
from app.db.bootstrap import initialize_database_schema
from app.api.router import api_v1_router, legacy_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application startup and shutdown lifecycle manager.
    Initializes storage and, when configured, initializes database schema.
    No hardcoded users or test/seed data are created automatically.
    """
    logger.info(f"Starting {settings.app_name} in {settings.environment} environment...")

    # Ensure storage paths exist
    os.makedirs(settings.storage_dir, exist_ok=True)
    os.makedirs(os.path.join(settings.storage_dir, "batches"), exist_ok=True)
    os.makedirs(os.path.join(settings.storage_dir, "uploads"), exist_ok=True)

    if settings.is_db_configured:
        db = None
        try:
            current_engine = get_engine()
            if settings.DB_TYPE == "json":
                load_json_database(current_engine, settings.JSON_DB_PATH)
            db = SessionLocal()
            initialize_database_schema(current_engine, db)
            logger.info(f"Database initialized ({settings.DB_TYPE} / {current_engine.dialect.name}).")
        except Exception as e:
            logger.error(f"Error during database startup initialization: {e}")
            if db is not None:
                db.rollback()
        finally:
            if db is not None:
                db.close()
    else:
        logger.info("Database is not configured yet. Waiting for UI Setup Wizard (/setup)...")

    yield

    logger.info(f"Shutting down {settings.app_name}...")


# Create FastAPI instance
app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Enterprise Quotation Intelligence & Engineering Analysis Backend",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Exception handler for domain AppExceptions
@app.exception_handler(AppException)
async def app_exception_handler(request: Request, exc: AppException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.message, "error_type": exc.__class__.__name__},
    )


# Generic uncaught exception handler to prevent leaking internal stack traces
@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception during request {request.method} {request.url}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An internal server error occurred. Please contact your system administrator."},
    )


# Register API Routers
app.include_router(api_v1_router)
app.include_router(legacy_router)


# Unified Frontend Integration (Serve compiled React SPA from dist)
dist_dir = Path(__file__).resolve().parent.parent.parent / "dist"
public_dir = Path(__file__).resolve().parent.parent.parent / "public"
assets_dir = dist_dir / "assets"
if assets_dir.is_dir():
    app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")


@app.get("/favicon.ico", include_in_schema=False)
async def favicon_ico():
    """Serve binary favicon.ico with proper image/x-icon MIME type."""
    for base in [dist_dir, public_dir]:
        ico = base / "favicon.ico"
        if ico.is_file():
            return FileResponse(ico, media_type="image/x-icon")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/api/v1/info")
@app.get("/api/info")
def system_info():
    """System information and health descriptor endpoint."""
    return {
        "service": settings.app_name,
        "version": settings.app_version,
        "status": "online",
        "api_v1": "/api/v1",
        "documentation": "/docs",
    }


@app.get("/{full_path:path}")
async def serve_spa_frontend(request: Request, full_path: str):
    """
    Serve compiled React SPA frontend.
    Falls back to index.html for client-side HTML5 routing (e.g. /quotations, /analysis).
    """
    # Exclude API endpoints, docs, and openapi schema
    if full_path.startswith(("api/", "api", "docs", "redoc", "openapi.json")):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API endpoint not found")

    # If specific static file exists in dist or public, serve it directly
    if full_path:
        for base in [dist_dir, public_dir]:
            static_file = base / full_path
            if static_file.is_file():
                return FileResponse(static_file)

    # Return index.html for root and all SPA routes
    index_file = dist_dir / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)

    return {
        "service": settings.app_name,
        "version": settings.app_version,
        "status": "online",
        "api_v1": "/api/v1",
        "documentation": "/docs",
    }
