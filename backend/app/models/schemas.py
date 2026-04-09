"""
Pydantic Models
Data schemas for API requests and responses
"""
from pydantic import BaseModel, Field, EmailStr
from typing import Optional, List, Dict, Any
from datetime import datetime
from enum import Enum


# ============== Enums ==============

class AQIBucket(str, Enum):
    GOOD = "Good"
    SATISFACTORY = "Satisfactory"
    MODERATE = "Moderate"
    POOR = "Poor"
    VERY_POOR = "Very Poor"
    SEVERE = "Severe"


class HealthRisk(str, Enum):
    LOW = "Low"
    MODERATE = "Moderate"
    HIGH = "High"
    SEVERE = "Severe"


class UserRole(str, Enum):
    ADMIN = "admin"
    USER = "user"


# ============== User Models ==============

class HealthCondition(str, Enum):
    NONE = "None"
    ASTHMA = "Asthma"
    HEART_DISEASE = "Heart Disease"
    LUNG_ISSUES = "Lung Issues"
    DIABETES = "Diabetes"
    COPD = "COPD"
    BRONCHITIS = "Bronchitis"


class UserBase(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    email: EmailStr
    full_name: Optional[str] = None


class UserCreate(UserBase):
    password: str = Field(..., min_length=6)
    role: UserRole = UserRole.USER
    # Health-aware parameters
    location: Optional[str] = Field(None, description="City/Area/Pincode")
    age: Optional[int] = Field(None, ge=1, le=120, description="User's age")
    health_conditions: Optional[List[HealthCondition]] = Field(default_factory=lambda: [HealthCondition.NONE], description="List of health conditions")
    is_smoker: Optional[bool] = Field(False, description="Smoking status")


class UserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    full_name: Optional[str] = None
    is_active: Optional[bool] = None
    # Health-aware parameters
    location: Optional[str] = None
    age: Optional[int] = Field(None, ge=1, le=120)
    health_conditions: Optional[List[HealthCondition]] = None
    is_smoker: Optional[bool] = None


class UserResponse(UserBase):
    id: str
    role: UserRole
    is_active: bool
    created_at: datetime
    # Health parameters
    location: Optional[str] = None
    age: Optional[int] = None
    health_conditions: Optional[List[HealthCondition]] = None
    is_smoker: Optional[bool] = None

    class Config:
        from_attributes = True


class HealthRiskRequest(BaseModel):
    user_id: Optional[str] = None
    location: str
    age: Optional[int] = None
    health_conditions: Optional[List[HealthCondition]] = None
    is_smoker: Optional[bool] = None


class DiseasePollutantDetail(BaseModel):
    pollutant: str
    value: float
    threshold: float
    unit: str
    diseases: List[str]
    description: str


class HealthRiskResponse(BaseModel):
    risk_level: HealthRisk
    risk_score: float
    aqi: float
    location: str
    recommendations: List[str]
    alert_message: Optional[str] = None
    predicted_diseases: Optional[List[str]] = None
    triggered_pollutants: Optional[List[DiseasePollutantDetail]] = None
    has_harmful_pollutants: Optional[bool] = None


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# ============== Measurement Models ==============

class MeasurementBase(BaseModel):
    pm25: Optional[float] = Field(None, alias="PM2.5", ge=0)
    pm10: Optional[float] = Field(None, alias="PM10", ge=0)
    no: Optional[float] = Field(None, alias="NO", ge=0)
    no2: Optional[float] = Field(None, alias="NO2", ge=0)
    co: Optional[float] = Field(None, alias="CO", ge=0)
    so2: Optional[float] = Field(None, alias="SO2", ge=0)
    o3: Optional[float] = Field(None, alias="O3", ge=0)
    nh3: Optional[float] = Field(None, alias="NH3", ge=0)
    benzene: Optional[float] = Field(None, alias="Benzene", ge=0)
    toluene: Optional[float] = Field(None, alias="Toluene", ge=0)
    xylene: Optional[float] = Field(None, alias="Xylene", ge=0)
    aqi: Optional[float] = Field(None, alias="AQI", ge=0)
    aqi_bucket: Optional[AQIBucket] = None


class StationMeasurement(MeasurementBase):
    station_id: str
    timestamp: datetime


class CityMeasurement(MeasurementBase):
    city: str
    timestamp: datetime


class MeasurementResponse(MeasurementBase):
    id: str
    city: Optional[str] = None
    station_id: Optional[str] = None
    timestamp: datetime
    source: str = "csv"  # csv, openweathermap, nasa, cpcb
    
    class Config:
        from_attributes = True
        populate_by_name = True


# ============== Station Models ==============

class StationBase(BaseModel):
    station_id: str
    station_name: str
    city: str
    state: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    status: str = "Active"


class StationCreate(StationBase):
    pass


class StationResponse(StationBase):
    id: str
    
    class Config:
        from_attributes = True


# ============== Prediction Models ==============

class AQIPrediction(BaseModel):
    city: str
    timestamp: datetime
    predicted_aqi: float
    predicted_bucket: AQIBucket
    confidence: float = Field(..., ge=0, le=1)
    prediction_date: datetime
    model_version: str


class HealthRiskPrediction(BaseModel):
    city: str
    timestamp: datetime
    risk_level: HealthRisk
    risk_score: float = Field(..., ge=0, le=100)
    contributing_factors: List[str]
    recommendations: List[str]


class ForecastRequest(BaseModel):
    city: str
    hours_ahead: int = Field(24, ge=1, le=168)  # Max 7 days


class ForecastResponse(BaseModel):
    city: str
    forecasts: List[AQIPrediction]
    generated_at: datetime


# ============== Analytics Models ==============

class TrendData(BaseModel):
    timestamp: datetime
    value: float


class CityAnalytics(BaseModel):
    city: str
    current_aqi: float
    current_bucket: AQIBucket
    avg_aqi_24h: float
    avg_aqi_7d: float
    trend: str  # "increasing", "decreasing", "stable"
    dominant_pollutant: str
    health_risk: HealthRisk


class DashboardStats(BaseModel):
    total_cities: int
    total_stations: int
    avg_national_aqi: float
    cities_with_severe_aqi: int
    last_updated: datetime


class TimeSeriesData(BaseModel):
    city: str
    pollutant: str
    data: List[TrendData]


# ============== Config Models ==============

class APIKeyConfig(BaseModel):
    openweathermap: Optional[str] = None
    nasa: Optional[str] = None
    cpcb: Optional[str] = None


class AlertThreshold(BaseModel):
    pollutant: str
    warning_level: float
    danger_level: float


class SystemConfig(BaseModel):
    api_keys: APIKeyConfig
    alert_thresholds: List[AlertThreshold]
    notification_enabled: bool = False
    data_refresh_interval_minutes: int = 60


# ============== Report Models ==============

class ReportRequest(BaseModel):
    city: Optional[str] = None
    start_date: datetime
    end_date: datetime
    include_predictions: bool = True
    format: str = "pdf"  # pdf, csv


class ReportResponse(BaseModel):
    report_id: str
    status: str  # "generating", "completed", "failed"
    download_url: Optional[str] = None
    generated_at: Optional[datetime] = None
