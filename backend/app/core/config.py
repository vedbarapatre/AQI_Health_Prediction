"""
Application Configuration
Manages all settings and environment variables
"""
from pydantic_settings import BaseSettings
from typing import Optional, List
import os


class Settings(BaseSettings):
    # Application
    APP_NAME: str = "AQI Prediction System"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = True
    
    # Server
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    
    # MongoDB
    MONGODB_URL: str = "mongodb://localhost:27017"
    MONGODB_DB_NAME: str = "AQi_system"
    
    # JWT Authentication
    SECRET_KEY: str = "your-super-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours
    
    # External APIs
    OPENWEATHER_API_KEY: Optional[str] = None  # OpenWeatherMap API key
    NASA_API_KEY: Optional[str] = None
    CPCB_API_KEY: Optional[str] = None
    WAQI_API_TOKEN: Optional[str] = None
    
    # Notifications (optional)
    TWILIO_ACCOUNT_SID: Optional[str] = None
    TWILIO_AUTH_TOKEN: Optional[str] = None
    TWILIO_PHONE_NUMBER: Optional[str] = None
    SENDGRID_API_KEY: Optional[str] = None

    # SMTP Email (Gmail)
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    SMTP_FROM_NAME: str = "AQI Health Alerts"
    
    # AQI Thresholds
    AQI_THRESHOLDS: dict = {
        "good": (0, 50),
        "satisfactory": (51, 100),
        "moderate": (101, 200),
        "poor": (201, 300),
        "very_poor": (301, 400),
        "severe": (401, 500)
    }
    
    # Health Risk Thresholds
    HEALTH_RISK_THRESHOLDS: dict = {
        "low": (0, 100),
        "moderate": (101, 200),
        "high": (201, 300),
        "severe": (301, 500)
    }
    
    # CORS
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:8501",
        "http://127.0.0.1:3000"
    ]
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        case_sensitive = True
        extra = "ignore"


settings = Settings()
