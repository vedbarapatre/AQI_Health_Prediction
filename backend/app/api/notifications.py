"""
Notifications API
Email alert subscription management and SMTP delivery endpoints.
"""
from fastapi import APIRouter, HTTPException, Depends, BackgroundTasks
from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime
import logging

from ..core.database import Database
from ..core.security import get_current_active_user
from ..services.email_service import email_service
from ..services.health_risk_service import health_predictor
from ..api.health import get_aqi_for_location

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/notifications", tags=["Notifications"])


# ---------- Schemas ----------

class EmailSubscribeRequest(BaseModel):
    email: EmailStr
    notify_on: Optional[list] = ["High", "Severe"]  # risk levels that trigger alert


class EmailSubscribeResponse(BaseModel):
    success: bool
    message: str


class TestAlertRequest(BaseModel):
    email: EmailStr


# ---------- Helpers ----------

async def _send_alert_for_user(user: dict):
    """Internal helper: fetch AQI risk and send email alert if warranted."""
    location = user.get("location", "Delhi")
    age = user.get("age")
    health_conditions = user.get("health_conditions", ["None"])
    is_smoker = user.get("is_smoker", False)
    email = user.get("email_alerts_to") or user.get("email")

    if not email:
        return

    aqi_data = await get_aqi_for_location(location)
    risk_data = await health_predictor.predict_health_risk(
        aqi=aqi_data["aqi"],
        pm25=aqi_data.get("pm2_5", 0),
        pm10=aqi_data.get("pm10", 0),
        no2=aqi_data.get("no2", 0),
        so2=aqi_data.get("so2", 0),
        o3=aqi_data.get("o3", 0),
        co=aqi_data.get("co", 0),
        age=age,
        health_conditions=health_conditions,
        is_smoker=is_smoker,
    )

    notify_on = user.get("notify_on", ["High", "Severe"])
    if risk_data["risk_level"] in notify_on and risk_data.get("should_notify", False):
        email_service.send_health_alert(
            to_email=email,
            username=user.get("username", "User"),
            location=location,
            aqi=aqi_data["aqi"],
            risk_level=risk_data["risk_level"],
            alert_message=risk_data.get("alert_message", "Air quality requires your attention."),
            recommendations=risk_data.get("recommendations", []),
            predicted_diseases=risk_data.get("predicted_diseases", []),
            triggered_pollutants=risk_data.get("triggered_pollutants", []),
        )


# ---------- Routes ----------

@router.post("/subscribe", response_model=EmailSubscribeResponse)
async def subscribe_email_alerts(
    request: EmailSubscribeRequest,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_active_user),
):
    """
    Subscribe the logged-in user to email health alerts.
    Stores the email preference in MongoDB and sends a confirmation.
    """
    db = Database.get_database()

    await db.users.update_one(
        {"_id": current_user["_id"]},
        {
            "$set": {
                "email_alerts_enabled": True,
                "email_alerts_to": str(request.email),
                "notify_on": request.notify_on,
                "alerts_subscribed_at": datetime.utcnow(),
            }
        },
    )

    # Send confirmation email in background so the API responds instantly
    background_tasks.add_task(
        email_service.send_subscription_confirmation,
        to_email=str(request.email),
        username=current_user.get("username", "User"),
    )

    logger.info(f"User {current_user['username']} subscribed to email alerts at {request.email}")
    return EmailSubscribeResponse(
        success=True,
        message=f"Subscribed! A confirmation has been sent to {request.email}.",
    )


@router.post("/unsubscribe", response_model=EmailSubscribeResponse)
async def unsubscribe_email_alerts(
    current_user: dict = Depends(get_current_active_user),
):
    """Unsubscribe the logged-in user from email health alerts."""
    db = Database.get_database()

    await db.users.update_one(
        {"_id": current_user["_id"]},
        {"$set": {"email_alerts_enabled": False}},
    )

    logger.info(f"User {current_user['username']} unsubscribed from email alerts")
    return EmailSubscribeResponse(
        success=True,
        message="You have been unsubscribed from email alerts.",
    )


@router.get("/status")
async def get_notification_status(
    current_user: dict = Depends(get_current_active_user),
):
    """Get the current email alert subscription status for the logged-in user."""
    return {
        "email_alerts_enabled": current_user.get("email_alerts_enabled", False),
        "email_alerts_to": current_user.get("email_alerts_to"),
        "notify_on": current_user.get("notify_on", ["High", "Severe"]),
        "subscribed_at": current_user.get("alerts_subscribed_at"),
    }


@router.post("/send-test", response_model=EmailSubscribeResponse)
async def send_test_alert(
    request: TestAlertRequest,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_active_user),
):
    """Send a test health alert email to the provided address."""
    background_tasks.add_task(
        email_service.send_health_alert,
        to_email=str(request.email),
        username=current_user.get("username", "User"),
        location=current_user.get("location", "Delhi"),
        aqi=185.0,
        risk_level="High",
        alert_message="This is a test alert. Air quality is at an elevated level.",
        recommendations=[
            "Limit prolonged outdoor activities.",
            "Wear an N95 mask if going outside.",
            "Keep windows closed and use an air purifier.",
            "Stay hydrated and avoid strenuous exercise.",
        ],
        predicted_diseases=["Asthma", "Bronchitis", "Throat Irritation"],
        triggered_pollutants=[
            {"pollutant": "PM2.5", "value": 85.0, "threshold": 60, "unit": "µg/m³",
             "diseases": ["Asthma", "Bronchitis", "Lung Cancer (long-term)"], "description": "Fine particulate"},
        ],
    )
    return EmailSubscribeResponse(
        success=True,
        message=f"Test alert email dispatched to {request.email}.",
    )


@router.post("/check-and-alert", response_model=EmailSubscribeResponse)
async def check_risk_and_send_alert(
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_active_user),
):
    """
    Check the logged-in user's current health risk using live AQI + their health
    profile and immediately send an alert email if the risk level matches their
    notify_on preference.
    """
    email = current_user.get("email_alerts_to") or current_user.get("email")
    if not email:
        raise HTTPException(status_code=400, detail="No email address configured. Please subscribe to alerts first.")

    if not current_user.get("email_alerts_enabled", False):
        raise HTTPException(status_code=400, detail="Email alerts are not enabled. Please subscribe first.")

    location = current_user.get("location", "Delhi")
    age = current_user.get("age")
    health_conditions = current_user.get("health_conditions", ["None"])
    is_smoker = current_user.get("is_smoker", False)
    notify_on = current_user.get("notify_on", ["High", "Severe"])

    aqi_data = await get_aqi_for_location(location)

    risk_data = await health_predictor.predict_health_risk(
        aqi=aqi_data["aqi"],
        pm25=aqi_data.get("pm2_5", 0),
        pm10=aqi_data.get("pm10", 0),
        no2=aqi_data.get("no2", 0),
        so2=aqi_data.get("so2", 0),
        o3=aqi_data.get("o3", 0),
        co=aqi_data.get("co", 0),
        age=age,
        health_conditions=health_conditions,
        is_smoker=is_smoker,
    )

    risk_level = risk_data["risk_level"]

    if risk_level in notify_on:
        background_tasks.add_task(
            email_service.send_health_alert,
            to_email=email,
            username=current_user.get("username", "User"),
            location=location,
            aqi=aqi_data["aqi"],
            risk_level=risk_level,
            alert_message=risk_data.get("alert_message", "Air quality requires your attention."),
            recommendations=risk_data.get("recommendations", []),
            predicted_diseases=risk_data.get("predicted_diseases", []),
            triggered_pollutants=risk_data.get("triggered_pollutants", []),
        )
        logger.info(f"On-demand alert dispatched to {email} for {location} — {risk_level} (AQI {aqi_data['aqi']})")
        return EmailSubscribeResponse(
            success=True,
            message=f"✅ {risk_level} risk (AQI {aqi_data['aqi']} in {location}). Alert email sent to {email}.",
        )
    else:
        return EmailSubscribeResponse(
            success=True,
            message=f"ℹ️ Current risk is {risk_level} (AQI {aqi_data['aqi']} in {location}). No email sent — risk is below your threshold ({', '.join(notify_on)}).",
        )


@router.post("/trigger-alerts")
async def trigger_alerts_for_all_subscribers(
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_active_user),
):
    """
    Admin endpoint: scan all subscribed users and fire email alerts
    for those whose current AQI risk matches their notification preference.
    """
    from ..core.security import require_admin
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")

    db = Database.get_database()
    subscribed_users = await db.users.find(
        {"email_alerts_enabled": True}
    ).to_list(length=500)

    for user in subscribed_users:
        background_tasks.add_task(_send_alert_for_user, user)

    return {
        "message": f"Alert check triggered for {len(subscribed_users)} subscribed users.",
        "count": len(subscribed_users),
    }
