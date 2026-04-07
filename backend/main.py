"""
AQI Prediction System - FastAPI Backend
Main application entry point
"""
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
import logging
import time

from app.core.config import settings
from app.core.database import Database
from app.api import auth_router, data_router, predictions_router, health_router, notifications_router
from app.api.ml import router as ml_router
from app.api.admin import router as admin_router

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan events"""
    # Startup
    logger.info("Starting AQI Prediction System API...")
    
    try:
        await Database.connect()
        await Database.create_indexes()
        logger.info("Database connected and indexes created")
    except Exception as e:
        logger.warning(f"Database connection failed: {e}. Running without database.")
    
    yield
    
    # Shutdown
    await Database.disconnect()
    logger.info("AQI Prediction System API shutdown complete")


# Create FastAPI app
app = FastAPI(
    title=settings.APP_NAME,
    description="""
    ## AI-Based Air Quality & Health Prediction System
    
    This API provides:
    - **Real-time AQI Data**: Current air quality measurements from multiple sources
    - **AQI Forecasting**: ML-powered predictions for future air quality
    - **Health Risk Assessment**: AI classification of health risks based on pollution levels
    - **Data Management**: Upload and manage air quality data
    - **User Authentication**: JWT-based authentication with role-based access
    
    ### Data Sources
    - User-provided CSV data
    - OpenWeatherMap Air Pollution API
    - NASA GEOS-CF API (optional)
    - CPCB India API
    
    ### ML Models
    - Random Forest for AQI forecasting
    - Decision Tree for health risk classification
    """,
    version=settings.APP_VERSION,
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc"
)

# Request timing middleware (added first so CORS wraps around it)
@app.middleware("http")
async def add_process_time_header(request: Request, call_next):
    start_time = time.time()
    response = await call_next(request)
    process_time = time.time() - start_time
    response.headers["X-Process-Time"] = str(round(process_time * 1000, 2))
    return response


# Configure CORS (added last so it runs first — outermost middleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Exception handler
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected error occurred. Please try again later."}
    )


# Include routers
app.include_router(auth_router, prefix="/api")
app.include_router(data_router, prefix="/api")
app.include_router(predictions_router, prefix="/api")
app.include_router(ml_router, prefix="/api")
app.include_router(admin_router, prefix="/api")
app.include_router(health_router, prefix="/api")
app.include_router(notifications_router, prefix="/api")


# Health check endpoint
@app.get("/", tags=["Health"])
async def root():
    """Root endpoint - API health check"""
    return {
        "name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "healthy",
        "documentation": "/docs"
    }


@app.get("/health", tags=["Health"])
async def health_check():
    """Detailed health check"""
    try:
        db = Database.get_database()
        await db.command('ping')
        db_status = "connected"
    except Exception:
        db_status = "disconnected"
    
    return {
        "status": "healthy",
        "database": db_status,
        "version": settings.APP_VERSION
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.DEBUG
    )
