"""
API module
"""
from .auth import router as auth_router
from .data import router as data_router
from .predictions import router as predictions_router
from .health import router as health_router
from .notifications import router as notifications_router

__all__ = ["auth_router", "data_router", "predictions_router", "health_router", "notifications_router"]
