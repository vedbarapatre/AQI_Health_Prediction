"""
Health Risk Prediction Service
Uses trained ML model to predict health risks based on user profile and AQI
Includes pollutant-based disease prediction based on CPCB/evidence-based thresholds.
"""
import numpy as np
from pathlib import Path
import pickle
from typing import Dict, List, Optional, Tuple
import logging

logger = logging.getLogger(__name__)

# ──────────────────────────────────────────────────────────────────
# Evidence-based pollutant → disease mapping (from CPCB reference)
# ──────────────────────────────────────────────────────────────────
POLLUTANT_DISEASE_MAP = {
    # (pollutant_key, harmful_threshold_µg_m3_or_mg_m3, diseases_list)
    "pm25": {
        "threshold": 60,
        "unit": "µg/m³",
        "diseases": ["Asthma", "Bronchitis", "Lung Cancer (long-term)", "Heart Disease"],
        "description": "Fine particulate matter (PM2.5) penetrates deep into lungs"
    },
    "pm10": {
        "threshold": 100,
        "unit": "µg/m³",
        "diseases": ["Throat Irritation", "Cough", "Respiratory Issues"],
        "description": "Coarse particulate matter irritates the upper respiratory tract"
    },
    "no2": {
        "threshold": 80,
        "unit": "µg/m³",
        "diseases": ["Lung Inflammation", "Asthma Worsening", "Respiratory Infections"],
        "description": "Nitrogen dioxide inflames airways and worsens asthma"
    },
    "so2": {
        "threshold": 80,
        "unit": "µg/m³",
        "diseases": ["Breathing Difficulty", "Eye Irritation", "Bronchospasm"],
        "description": "Sulphur dioxide causes bronchoconstriction and eye/skin irritation"
    },
    "co": {
        "threshold": 2,  # mg/m³ — OWM returns µg/m³, converted below
        "threshold_raw_ugm3": 2000,  # OWM unit: µg/m³
        "unit": "mg/m³",
        "diseases": ["Headache", "Dizziness", "Oxygen Deficiency", "Cardiovascular Stress"],
        "description": "Carbon monoxide displaces oxygen in blood"
    },
    "o3": {
        "threshold": 100,
        "unit": "µg/m³",
        "diseases": ["Chest Pain", "Lung Irritation", "Reduced Lung Function"],
        "description": "Ground-level ozone irritates airways and triggers chest pain"
    },
}


def get_diseases_from_pollutants(
    pm25: float = 0,
    pm10: float = 0,
    no2: float = 0,
    so2: float = 0,
    co: float = 0,      # OWM returns µg/m³ for CO
    o3: float = 0,
) -> Dict:
    """
    Predict likely diseases from pollutant concentrations.
    Returns per-pollutant status and a consolidated disease list.
    """
    triggered: List[Dict] = []
    all_diseases: List[str] = []

    checks = [
        ("pm25",  pm25,  POLLUTANT_DISEASE_MAP["pm25"]["threshold"]),
        ("pm10",  pm10,  POLLUTANT_DISEASE_MAP["pm10"]["threshold"]),
        ("no2",   no2,   POLLUTANT_DISEASE_MAP["no2"]["threshold"]),
        ("so2",   so2,   POLLUTANT_DISEASE_MAP["so2"]["threshold"]),
        ("co",    co,    POLLUTANT_DISEASE_MAP["co"]["threshold_raw_ugm3"]),  # µg/m³ from OWM
        ("o3",    o3,    POLLUTANT_DISEASE_MAP["o3"]["threshold"]),
    ]

    for key, value, threshold in checks:
        info = POLLUTANT_DISEASE_MAP[key]
        is_harmful = value is not None and value > 0 and float(value) > threshold
        if is_harmful:
            triggered.append({
                "pollutant": key.upper().replace("PM25", "PM2.5"),
                "value": round(float(value), 2),
                "threshold": threshold,
                "unit": info["unit"],
                "diseases": info["diseases"],
                "description": info["description"],
            })
            for d in info["diseases"]:
                if d not in all_diseases:
                    all_diseases.append(d)

    return {
        "triggered_pollutants": triggered,
        "predicted_diseases": all_diseases,
        "has_harmful_pollutants": len(triggered) > 0,
    }

class HealthRiskPredictor:
    def __init__(self):
        self.model = None
        self.scaler = None
        self.label_encoder = None
        self.features = None
        self.is_loaded = False
        self.model_path = Path(__file__).parent.parent / "ml_models" / "health_risk_model.pkl"
        
    def load_model(self):
        """Load the trained model"""
        try:
            if self.model_path.exists():
                logger.info(f"Loading model from {self.model_path}")
                with open(self.model_path, 'rb') as f:
                    model_data = pickle.load(f)
                    self.model = model_data['model']
                    self.scaler = model_data['scaler']
                    self.label_encoder = model_data['label_encoder']
                    self.features = model_data['features']
                    self.is_loaded = True
                    logger.info(f"Model loaded successfully. Accuracy: {model_data.get('accuracy', 'N/A')}")
                    return True
            else:
                logger.warning(f"Model not found at {self.model_path}")
                return False
        except Exception as e:
            logger.error(f"Error loading model: {e}")
            return False
    
    async def predict_health_risk(
        self,
        aqi: float,
        pm25: float = 0,
        pm10: float = 0,
        no2: float = 0,
        so2: float = 0,
        o3: float = 0,
        co: float = 0,
        temperature: float = 25,
        humidity: float = 50,
        wind_speed: float = 5,
        age: Optional[int] = None,
        health_conditions: Optional[List[str]] = None,
        is_smoker: bool = False
    ) -> Dict:
        """
        Predict health risk based on AQI data and user profile.
        Also predicts diseases from pollutant concentrations.
        """
        
        # Load model if not loaded
        if not self.is_loaded:
            self.load_model()
        
        # Base risk calculation
        if self.is_loaded and self.model:
            # Use ML model prediction
            base_risk_score, base_risk_level = self._ml_predict(
                aqi, pm10, pm25, no2, so2, o3, temperature, humidity, wind_speed
            )
        else:
            # Fallback to rule-based
            base_risk_score = self._calculate_base_risk(aqi)
            base_risk_level = self._get_risk_level(base_risk_score)
        
        # Adjust for user profile
        adjusted_score = self._adjust_for_user_profile(
            base_risk_score, age, health_conditions, is_smoker
        )
        
        # Final risk level after adjustment
        risk_level = self._get_risk_level(adjusted_score)
        
        # ── Disease prediction from pollutant levels ──────────────────────
        disease_info = get_diseases_from_pollutants(
            pm25=pm25, pm10=pm10, no2=no2, so2=so2, co=co, o3=o3
        )
        
        # Generate recommendations
        recommendations = await self._generate_recommendations(
            risk_level, aqi, age, health_conditions, is_smoker,
            predicted_diseases=disease_info["predicted_diseases"]
        )
        
        # Check if alert needed
        alert_message = self._get_alert_message(risk_level, health_conditions, aqi)
        
        return {
            "risk_level": risk_level,
            "risk_score": round(adjusted_score, 2),
            "base_risk_score": round(base_risk_score, 2),
            "recommendations": recommendations,
            "alert_message": alert_message,
            "should_notify": risk_level in ["High", "Severe"],
            # ── New disease fields ──────────────────────────────────────
            "predicted_diseases": disease_info["predicted_diseases"],
            "triggered_pollutants": disease_info["triggered_pollutants"],
            "has_harmful_pollutants": disease_info["has_harmful_pollutants"],
        }
    
    def _ml_predict(self, aqi, pm10, pm25, no2, so2, o3, temp, humidity, wind):
        """Use ML model to predict risk"""
        try:
            # Prepare features in correct order
            feature_map = {
                'AQI': aqi,
                'PM10': pm10,
                'PM2_5': pm25,
                'NO2': no2,
                'SO2': so2,
                'O3': o3,
                'Temperature': temp,
                'Humidity': humidity,
                'WindSpeed': wind
            }
            
            features = [feature_map.get(f, 0) for f in self.features]
            X = np.array([features])
            X_scaled = self.scaler.transform(X)
            
            # Get prediction
            prediction = self.model.predict(X_scaled)[0]
            
            # Convert to risk level
            risk_level = self.label_encoder.inverse_transform([prediction])[0]
            
            # The base score must represent danger magnitude to be correctly scaled
            # by user vulnerabilities (age, conditions, smoking).
            # Model confidence/probabilities should NOT be used as the base risk score.
            risk_score = self._calculate_base_risk(aqi)
            
            return risk_score, risk_level
        except Exception as e:
            logger.error(f"ML prediction error: {e}")
            return self._calculate_base_risk(aqi), self._get_risk_level(self._calculate_base_risk(aqi))
    
    def _calculate_base_risk(self, aqi: float) -> float:
        """Calculate base risk score from AQI (fallback)"""
        if aqi <= 50:
            return 15
        elif aqi <= 100:
            return 35
        elif aqi <= 200:
            return 60
        elif aqi <= 300:
            return 80
        else:
            return 95
    
    def _adjust_for_user_profile(
        self,
        base_score: float,
        age: Optional[int],
        health_conditions: Optional[List[str]],
        is_smoker: bool
    ) -> float:
        """Adjust risk score based on user profile"""
        adjusted_score = base_score
        
        # Age adjustment
        if age:
            if age < 12:
                adjusted_score *= 1.4  # Children very vulnerable
            elif age < 18:
                adjusted_score *= 1.2  # Teenagers
            elif age > 65:
                adjusted_score *= 1.35  # Elderly very vulnerable
            elif age > 50:
                adjusted_score *= 1.15
        
        # Health conditions adjustment
        high_risk_conditions = ['Asthma', 'Heart Disease', 'Lung Issues', 'COPD', 'Bronchitis']
        moderate_risk_conditions = ['Diabetes']
        
        if health_conditions:
            condition_multiplier = 1.0
            for condition in health_conditions:
                if condition in high_risk_conditions:
                    condition_multiplier = max(condition_multiplier, 1.5)
                elif condition in moderate_risk_conditions:
                    condition_multiplier = max(condition_multiplier, 1.25)
            adjusted_score *= condition_multiplier
        
        # Smoking adjustment
        if is_smoker:
            adjusted_score *= 1.3
        
        return min(adjusted_score, 100)  # Cap at 100
    
    def _get_risk_level(self, risk_score: float) -> str:
        """Convert risk score to risk level"""
        if risk_score < 25:
            return "Low"
        elif risk_score < 50:
            return "Moderate"
        elif risk_score < 75:
            return "High"
        else:
            return "Severe"
    
    async def _generate_recommendations(
        self,
        risk_level: str,
        aqi: float,
        age: Optional[int],
        health_conditions: Optional[List[str]],
        is_smoker: bool,
        predicted_diseases: Optional[List[str]] = None,
    ) -> List[str]:
        """Generate personalized health recommendations dynamically using Gemini API"""
        try:
            import os
            import google.generativeai as genai
            genai.configure(api_key=os.getenv("GEMINI_API_KEY", ""))
            model = genai.GenerativeModel("gemini-2.5-flash")

            disease_str = ", ".join(predicted_diseases) if predicted_diseases else "None"
            prompt = (
                f"You are a medical AI assistant providing air quality health recommendations.\n"
                f"Context:\n"
                f"Risk Level: {risk_level}\n"
                f"AQI (Air Quality Index): {aqi}\n"
                f"User Age: {age if age else 'Unknown'}\n"
                f"Pre-existing Health Conditions: {', '.join(health_conditions) if health_conditions else 'None'}\n"
                f"Predicted Pollution-Related Diseases: {disease_str}\n"
                f"Smoker: {'Yes' if is_smoker else 'No'}\n\n"
                f"Generate exactly 4-6 bullet points of actionable, highly personalized health advice based on this exact condition mix. "
                f"If there are predicted diseases, include specific advice for managing those diseases under the current AQI. "
                f"Return ONLY the plain text items separated by newlines, with NO markdown formatting, NO bullet point asterisks, and NO introductory text. Each line should be one tip."
            )
            
            response = await model.generate_content_async(prompt)
            text = response.text.strip()
            
            # Parse response into a list and clean up any potential prefixes
            items = []
            for line in text.split('\n'):
                cleaned = line.strip().lstrip('*-•> ').strip()
                if len(cleaned) > 5:
                    items.append(cleaned)
                    
            if len(items) >= 2:
                # Prepend an emoji indicator based on risk if not present
                if risk_level == "Low" and not items[0].startswith("✅"):
                    items.insert(0, f"✅ Air quality is good (AQI {int(aqi)}).")
                elif risk_level == "Moderate" and not items[0].startswith("⚠️"):
                    items.insert(0, f"⚠️ Air quality is moderate (AQI {int(aqi)}).")
                elif risk_level == "High" and not items[0].startswith("🚨"):
                    items.insert(0, f"🚨 Air quality is unhealthy (AQI {int(aqi)}). Take precautions.")
                elif risk_level == "Severe" and not items[0].startswith("🚨"):
                    items.insert(0, f"🚨 EMERGENCY: Air quality is hazardous (AQI {int(aqi)})!")
                    
                return items
        except Exception as e:
            logger.error(f"Error generating dynamic recommendations with Gemini: {e}")
            
        # Fallback to static recommendations if API fails
        recommendations = []
        if risk_level == "Low":
            recommendations.append("✅ Air quality is good. Safe for all outdoor activities.")
            recommendations.append("Great day for exercise and outdoor recreation.")
        elif risk_level == "Moderate":
            recommendations.append("⚠️ Air quality is acceptable for most people.")
            if health_conditions and any(c in ['Asthma', 'Lung Issues', 'COPD'] for c in health_conditions):
                recommendations.append("🔹 Sensitive groups should limit prolonged outdoor exertion.")
                recommendations.append("🔹 Consider wearing an N95 mask if going outdoors for extended periods.")
        elif risk_level == "High":
            recommendations.append("🚨 Air quality is unhealthy. Everyone should reduce outdoor activities.")
            recommendations.append("🔹 Wear an N95 or KN95 mask when outdoors.")
            recommendations.append("🔹 Keep windows closed and use air purifiers indoors.")
            if health_conditions:
                recommendations.append("⚠️ If you have respiratory or heart conditions, avoid outdoor activities entirely.")
        else:  # Severe
            recommendations.append("🚨 EMERGENCY: Air quality is hazardous!")
            recommendations.append("❌ Avoid ALL outdoor activities.")
            recommendations.append("🏠 Stay indoors with windows closed.")
            recommendations.append("🔹 Use air purifiers and keep AC on recirculate mode.")
            recommendations.append("💊 Keep emergency medications accessible.")
            if health_conditions:
                recommendations.append("🏥 Seek medical attention if you experience breathing difficulties.")
        
        # Age-specific fallback
        if age and (age < 12 or age > 65) and aqi > 100:
            recommendations.append(f"👴👶 Extra caution for {'children' if age < 12 else 'elderly'} - stay indoors.")
        
        # Smoker-specific fallback
        if is_smoker and aqi > 100:
            recommendations.append("🚭 Smoking combined with poor air quality significantly increases health risks.")
            
        return recommendations
    
    def _get_alert_message(
        self,
        risk_level: str,
        health_conditions: Optional[List[str]],
        aqi: float
    ) -> Optional[str]:
        """Get alert message for notifications"""
        if risk_level == "Severe":
            if health_conditions and any(c != 'None' for c in health_conditions):
                conditions = [c for c in health_conditions if c != 'None']
                return f"🚨 SEVERE HEALTH ALERT: Hazardous AQI ({int(aqi)}) - High risk for {', '.join(conditions)} patients!"
            return f"🚨 SEVERE HEALTH ALERT: Hazardous AQI ({int(aqi)}) detected! Stay indoors."
        elif risk_level == "High":
            if health_conditions:
                if 'Asthma' in health_conditions:
                    return f"⚠️ HIGH RISK for Asthma patients! Current AQI: {int(aqi)}. Avoid outdoor activities."
                if 'Heart Disease' in health_conditions:
                    return f"⚠️ HIGH RISK for Heart Disease patients! Current AQI: {int(aqi)}. Limit physical exertion."
                if any(c in ['COPD', 'Lung Issues', 'Bronchitis'] for c in health_conditions):
                    return f"⚠️ HIGH RISK for respiratory conditions! Current AQI: {int(aqi)}. Stay indoors."
            return f"⚠️ Unhealthy Air Quality Alert! Current AQI: {int(aqi)}. Reduce outdoor activities."
        return None


# Global instance
health_predictor = HealthRiskPredictor()
