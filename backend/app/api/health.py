"""
Health Risk Assessment API
Endpoints for personalized health risk prediction based on AQI and user profile
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import Optional
from ..models.schemas import HealthRiskRequest, HealthRiskResponse, HealthCondition
from ..services.health_risk_service import health_predictor
from ..core.security import get_current_active_user
from ..core.database import Database
import httpx
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/health", tags=["Health"])


async def get_aqi_for_location(location: str) -> dict:
    """
    Fetch real-time AQI data for a location.
    Prioritises live OpenWeatherMap data (same as Search-City), then falls back
    to the Mongo CSV snapshot, then to a hardcoded city estimate.
    """
    from ..services.api_fetcher import api_fetcher
    from ..api.data import calculate_composite_indian_aqi, calculate_indian_aqi_from_pm25

    # ── 1. Try Live API (WAQI for Accuracy, OWM as Fallback) ──────
    try:
        live = await api_fetcher.fetch_best_aqi(location)
        if live:
            # If source is WAQI, it's already using official AQI
            if live.get("source") == "waqi":
                indian_aqi = live.get("aqi")
            else:
                # If OWM, we need our composite logic
                pm25 = live.get("pm2_5") or 0
                pm10 = live.get("pm10") or 0
                no2  = live.get("no2") or 0
                so2  = live.get("so2") or 0
                o3   = live.get("o3") or 0
                co   = live.get("co") or 0
                indian_aqi = calculate_composite_indian_aqi(pm25=pm25, pm10=pm10, no2=no2, so2=so2, o3=o3, co=co)
                if indian_aqi == 0:
                    indian_aqi = api_fetcher.convert_owm_aqi_to_indian(live.get("aqi", 3))

            logger.info(f"Accurate AQI for {location}: {round(indian_aqi)} (Source: {live.get('source')})")
            return {
                "aqi": round(indian_aqi),
                "pm2_5": live.get("pm2_5", 0),
                "pm10": live.get("pm10", 0),
                "no2": live.get("no2", 0),
                "so2": live.get("so2", 0),
                "o3": live.get("o3", 0),
                "co": live.get("co", 0),
                "source": live.get("source"),
            }
    except Exception as live_err:
        logger.warning(f"Live API failed for {location}: {live_err}")

    # ── 2. Fall back to MongoDB CSV snapshot ───────────────────────────────
    try:
        db = Database.get_database()

        city_data = await db.measurements.find_one(
            {"City": {"$regex": f"^{location}$", "$options": "i"}},
            sort=[("Datetime", -1)]
        )

        if not city_data:
            similar_cities = await db.measurements.distinct("City")
            for city in similar_cities:
                if location.lower() in city.lower() or city.lower() in location.lower():
                    city_data = await db.measurements.find_one(
                        {"City": city}, sort=[("Datetime", -1)]
                    )
                    break

        if city_data:
            logger.info(f"DB snapshot AQI for {location}: {city_data.get('AQI')}")
            return {
                "aqi": city_data.get("AQI", 150),
                "pm2_5": city_data.get("PM2.5", 50),
                "pm10": city_data.get("PM10", 80),
                "no2": city_data.get("NO2", 30),
                "so2": city_data.get("SO2", 10),
                "o3": city_data.get("O3", 25),
                "co": city_data.get("CO", 0),
                "source": "database",
            }
    except Exception as db_err:
        logger.warning(f"DB lookup failed for {location}: {db_err}")

    # ── 3. Hardcoded city estimate ─────────────────────────────────────────
    logger.warning(f"No AQI data found for {location}, using estimated values")
    estimated_aqi = 120
    loc_lower = location.lower()
    if any(c in loc_lower for c in ['delhi', 'ncr', 'gurgaon', 'noida']):
        estimated_aqi = 180
    elif any(c in loc_lower for c in ['mumbai', 'pune', 'chennai']):
        estimated_aqi = 100
    elif any(c in loc_lower for c in ['bangalore', 'bengaluru', 'hyderabad']):
        estimated_aqi = 80

    return {
        "aqi": estimated_aqi,
        "pm2_5": estimated_aqi * 0.4,
        "pm10": estimated_aqi * 0.8,
        "no2": 35,
        "so2": 12,
        "o3": 30,
        "co": 0,
        "source": "estimated",
    }


@router.post("/risk-assessment", response_model=HealthRiskResponse)
async def assess_health_risk(
    request: HealthRiskRequest,
    current_user: dict = Depends(get_current_active_user)
):
    """
    Assess health risk based on location AQI and user profile.
    Requires authentication.
    """
    try:
        # Fetch real-time AQI for user's location
        aqi_data = await get_aqi_for_location(request.location)
        
        logger.info(f"AQI data for {request.location}: {aqi_data}")
        
        # Get health conditions as list of strings
        health_conditions_list = None
        if request.health_conditions:
            health_conditions_list = [hc.value if hasattr(hc, 'value') else str(hc) for hc in request.health_conditions]
        
        # Predict health risk
        risk_data = await health_predictor.predict_health_risk(
            aqi=aqi_data['aqi'],
            pm25=aqi_data.get('pm2_5', 0),
            pm10=aqi_data.get('pm10', 0),
            no2=aqi_data.get('no2', 0),
            so2=aqi_data.get('so2', 0),
            o3=aqi_data.get('o3', 0),
            co=aqi_data.get('co', 0),
            age=request.age,
            health_conditions=health_conditions_list,
            is_smoker=request.is_smoker or False
        )
        
        return HealthRiskResponse(
            risk_level=risk_data['risk_level'],
            risk_score=risk_data['risk_score'],
            aqi=aqi_data['aqi'],
            location=request.location,
            recommendations=risk_data['recommendations'],
            alert_message=risk_data.get('alert_message'),
            predicted_diseases=risk_data.get('predicted_diseases', []),
            triggered_pollutants=risk_data.get('triggered_pollutants', []),
            has_harmful_pollutants=risk_data.get('has_harmful_pollutants', False),
        )
        
    except Exception as e:
        logger.error(f"Error assessing health risk: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/my-risk")
async def get_my_health_risk(current_user: dict = Depends(get_current_active_user)):
    """
    Get health risk assessment for the logged-in user based on their profile.
    Uses user's stored location and health conditions.
    """
    try:
        # Get user's health profile from their record
        location = current_user.get("location", "Delhi")
        age = current_user.get("age")
        health_conditions = current_user.get("health_conditions", ["None"])
        is_smoker = current_user.get("is_smoker", False)
        
        # Fetch AQI for user's location
        aqi_data = await get_aqi_for_location(location)
        
        # Predict health risk
        risk_data = await health_predictor.predict_health_risk(
            aqi=aqi_data['aqi'],
            pm25=aqi_data.get('pm2_5', 0),
            pm10=aqi_data.get('pm10', 0),
            no2=aqi_data.get('no2', 0),
            so2=aqi_data.get('so2', 0),
            o3=aqi_data.get('o3', 0),
            co=aqi_data.get('co', 0),
            age=age,
            health_conditions=health_conditions,
            is_smoker=is_smoker
        )
        
        return {
            "user": current_user.get("username"),
            "location": location,
            "aqi": aqi_data['aqi'],
            "aqi_source": aqi_data.get('source', 'unknown'),
            "risk_level": risk_data['risk_level'],
            "risk_score": risk_data['risk_score'],
            "recommendations": risk_data['recommendations'],
            "alert_message": risk_data.get('alert_message'),
            "should_notify": risk_data.get('should_notify', False),
            "predicted_diseases": risk_data.get('predicted_diseases', []),
            "triggered_pollutants": risk_data.get('triggered_pollutants', []),
            "has_harmful_pollutants": risk_data.get('has_harmful_pollutants', False),
            "health_profile": {
                "age": age,
                "conditions": health_conditions,
                "is_smoker": is_smoker
            }
        }
        
    except Exception as e:
        logger.error(f"Error getting user health risk: {e}")
        raise HTTPException(status_code=500, detail=str(e))
