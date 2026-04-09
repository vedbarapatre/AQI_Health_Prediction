"""
External API Fetcher Service
Integrates with OpenWeatherMap, NASA, and CPCB APIs
"""
import httpx
import asyncio
from datetime import datetime, timedelta
from typing import List, Dict, Optional, Any
import logging

from ..core.config import settings

logger = logging.getLogger(__name__)


class APIFetcher:
    """Fetches air quality data from external APIs"""
    
    # OpenWeatherMap endpoints
    OWM_BASE_URL = "http://api.openweathermap.org/data/2.5"
    OWM_AIR_POLLUTION = f"{OWM_BASE_URL}/air_pollution"
    OWM_AIR_FORECAST = f"{OWM_BASE_URL}/air_pollution/forecast"
    OWM_AIR_HISTORY = f"{OWM_BASE_URL}/air_pollution/history"
    
    # NASA GEOS-CF (simplified endpoint - actual implementation varies)
    NASA_BASE_URL = "https://api.nasa.gov"
    
    # CPCB India API (data.gov.in)
    CPCB_BASE_URL = "https://api.data.gov.in/resource"
    CPCB_RESOURCE_ID = "3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69"  # AQI resource
    
    # WAQI API (aqicn.org)
    WAQI_BASE_URL = "https://api.waqi.info/feed"
    
    # Major Indian cities with coordinates
    INDIAN_CITIES = {
        "Delhi": (28.6139, 77.2090),
        "Mumbai": (19.0760, 72.8777),
        "Kolkata": (22.5726, 88.3639),
        "Chennai": (13.0827, 80.2707),
        "Bangalore": (12.9716, 77.5946),
        "Hyderabad": (17.3850, 78.4867),
        "Ahmedabad": (23.0225, 72.5714),
        "Pune": (18.5204, 73.8567),
        "Jaipur": (26.9124, 75.7873),
        "Lucknow": (26.8467, 80.9462)
    }
    
    def __init__(self):
        self.owm_api_key = settings.OPENWEATHER_API_KEY
        self.nasa_api_key = settings.NASA_API_KEY
        self.cpcb_api_key = settings.CPCB_API_KEY
        self.waqi_api_token = settings.WAQI_API_TOKEN
    
    async def fetch_openweathermap_current(
        self, lat: float, lon: float
    ) -> Optional[Dict[str, Any]]:
        """
        Fetch current air pollution data from OpenWeatherMap
        
        Returns:
            {
                "aqi": 1-5 (OpenWeatherMap scale),
                "co": float,
                "no": float,
                "no2": float,
                "o3": float,
                "so2": float,
                "pm2_5": float,
                "pm10": float,
                "nh3": float,
                "timestamp": datetime
            }
        """
        if not self.owm_api_key:
            logger.warning("OpenWeatherMap API key not configured")
            return None
        
        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    self.OWM_AIR_POLLUTION,
                    params={
                        "lat": lat,
                        "lon": lon,
                        "appid": self.owm_api_key
                    },
                    timeout=30.0
                )
                response.raise_for_status()
                data = response.json()
                
                if "list" in data and len(data["list"]) > 0:
                    item = data["list"][0]
                    components = item.get("components", {})
                    return {
                        "aqi": item.get("main", {}).get("aqi"),
                        "co": components.get("co"),
                        "no": components.get("no"),
                        "no2": components.get("no2"),
                        "o3": components.get("o3"),
                        "so2": components.get("so2"),
                        "pm2_5": components.get("pm2_5"),
                        "pm10": components.get("pm10"),
                        "nh3": components.get("nh3"),
                        "timestamp": datetime.fromtimestamp(item.get("dt", 0)),
                        "source": "openweathermap"
                    }
                
                return None
        except httpx.HTTPError as e:
            logger.error(f"OpenWeatherMap API error: {e}")
            return None
    
    async def fetch_openweathermap_forecast(
        self, lat: float, lon: float
    ) -> Optional[List[Dict[str, Any]]]:
        """
        Fetch air pollution forecast (4 days) from OpenWeatherMap
        """
        if not self.owm_api_key:
            logger.warning("OpenWeatherMap API key not configured")
            return None
        
        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    self.OWM_AIR_FORECAST,
                    params={
                        "lat": lat,
                        "lon": lon,
                        "appid": self.owm_api_key
                    },
                    timeout=30.0
                )
                response.raise_for_status()
                data = response.json()
                
                forecasts = []
                for item in data.get("list", []):
                    components = item.get("components", {})
                    forecasts.append({
                        "aqi": item.get("main", {}).get("aqi"),
                        "co": components.get("co"),
                        "no": components.get("no"),
                        "no2": components.get("no2"),
                        "o3": components.get("o3"),
                        "so2": components.get("so2"),
                        "pm2_5": components.get("pm2_5"),
                        "pm10": components.get("pm10"),
                        "nh3": components.get("nh3"),
                        "timestamp": datetime.fromtimestamp(item.get("dt", 0)),
                        "source": "openweathermap"
                    })
                
                return forecasts
        except httpx.HTTPError as e:
            logger.error(f"OpenWeatherMap forecast API error: {e}")
            return None
    
    async def fetch_openweathermap_history(
        self, lat: float, lon: float, start: datetime, end: datetime
    ) -> Optional[List[Dict[str, Any]]]:
        """
        Fetch historical air pollution data from OpenWeatherMap
        Note: Requires paid subscription
        """
        if not self.owm_api_key:
            return None
        
        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    self.OWM_AIR_HISTORY,
                    params={
                        "lat": lat,
                        "lon": lon,
                        "start": int(start.timestamp()),
                        "end": int(end.timestamp()),
                        "appid": self.owm_api_key
                    },
                    timeout=30.0
                )
                response.raise_for_status()
                data = response.json()
                
                history = []
                for item in data.get("list", []):
                    components = item.get("components", {})
                    history.append({
                        "aqi": item.get("main", {}).get("aqi"),
                        "co": components.get("co"),
                        "no": components.get("no"),
                        "no2": components.get("no2"),
                        "o3": components.get("o3"),
                        "so2": components.get("so2"),
                        "pm2_5": components.get("pm2_5"),
                        "pm10": components.get("pm10"),
                        "nh3": components.get("nh3"),
                        "timestamp": datetime.fromtimestamp(item.get("dt", 0)),
                        "source": "openweathermap"
                    })
                
                return history
        except httpx.HTTPError as e:
            logger.error(f"OpenWeatherMap history API error: {e}")
            return None
    
    async def fetch_waqi_data(self, city: str) -> Optional[Dict[str, Any]]:
        """
        Fetch real-time station data from WAQI (aqicn.org)
        This is HIGHLY ACCURATE as it pulls from official ground stations (CPCB).
        """
        if not self.waqi_api_token or "your_token" in self.waqi_api_token:
            return None
            
        try:
            async with httpx.AsyncClient() as client:
                url = f"{self.WAQI_BASE_URL}/{city}/"
                response = await client.get(
                    url,
                    params={"token": self.waqi_api_token},
                    timeout=30.0
                )
                response.raise_for_status()
                data = response.json()
                
                if data.get("status") == "ok":
                    d = data["data"]
                    iaqi = d.get("iaqi", {})
                    
                    return {
                        "aqi": d.get("aqi"),
                        "city": d.get("city", {}).get("name"),
                        "pm2_5": iaqi.get("pm25", {}).get("v"),
                        "pm10": iaqi.get("pm10", {}).get("v"),
                        "no2": iaqi.get("no2", {}).get("v"),
                        "so2": iaqi.get("so2", {}).get("v"),
                        "co": iaqi.get("co", {}).get("v", 0) * 1000, # Convert to µg/m³ for our logic
                        "o3": iaqi.get("o3", {}).get("v"),
                        "timestamp": datetime.now(),
                        "source": "waqi"
                    }
                return None
        except Exception as e:
            logger.error(f"WAQI API error for {city}: {e}")
            return None

    async def fetch_best_aqi(self, city_name: str) -> Optional[Dict[str, Any]]:
        """
        Fetch AQI prioritizing WAQI (Ground Stations) first, 
        then falling back to OpenWeatherMap (Models).
        """
        # 1. Try WAQI first for accuracy
        waqi_data = await self.fetch_waqi_data(city_name)
        if waqi_data:
            logger.info(f"Fetched ACCURATE ground-station data for {city_name} from WAQI")
            return waqi_data
            
        # 2. Fallback to OpenWeatherMap
        logger.info(f"WAQI not available for {city_name}, falling back to OWM")
        return await self.fetch_aqi_for_any_city(city_name)
    
    async def fetch_cpcb_data(
        self, city: Optional[str] = None, limit: int = 100
    ) -> Optional[List[Dict[str, Any]]]:
        """
        Fetch air quality data from CPCB (India) API
        """
        if not self.cpcb_api_key:
            logger.warning("CPCB API key not configured")
            return None
        
        try:
            async with httpx.AsyncClient() as client:
                params = {
                    "api-key": self.cpcb_api_key,
                    "format": "json",
                    "limit": limit
                }
                
                if city:
                    params["filters[city]"] = city
                
                response = await client.get(
                    f"{self.CPCB_BASE_URL}/{self.CPCB_RESOURCE_ID}",
                    params=params,
                    timeout=30.0
                )
                response.raise_for_status()
                data = response.json()
                
                records = []
                for item in data.get("records", []):
                    records.append({
                        "station_id": item.get("station"),
                        "city": item.get("city"),
                        "state": item.get("state"),
                        "pm2_5": self._safe_float(item.get("pm25")),
                        "pm10": self._safe_float(item.get("pm10")),
                        "no2": self._safe_float(item.get("no2")),
                        "so2": self._safe_float(item.get("so2")),
                        "co": self._safe_float(item.get("co")),
                        "o3": self._safe_float(item.get("ozone")),
                        "nh3": self._safe_float(item.get("nh3")),
                        "aqi": self._safe_float(item.get("pollutant_avg")),
                        "timestamp": datetime.now(),  # API may not provide exact timestamp
                        "source": "cpcb"
                    })
                
                return records
        except httpx.HTTPError as e:
            logger.error(f"CPCB API error: {e}")
            return None
    
    async def fetch_all_cities_current(self) -> List[Dict[str, Any]]:
        """
        Fetch current air quality for all major Indian cities
        """
        results = []
        
        tasks = []
        for city, (lat, lon) in self.INDIAN_CITIES.items():
            tasks.append(self._fetch_city_data(city, lat, lon))
        
        city_results = await asyncio.gather(*tasks, return_exceptions=True)
        
        for result in city_results:
            if isinstance(result, dict):
                results.append(result)
        
        return results
    
    async def _fetch_city_data(
        self, city: str, lat: float, lon: float
    ) -> Optional[Dict[str, Any]]:
        """Fetch data for a single city"""
        data = await self.fetch_openweathermap_current(lat, lon)
        if data:
            data["city"] = city
            data["latitude"] = lat
            data["longitude"] = lon
        return data
    
    def convert_owm_aqi_to_indian(self, owm_aqi: int) -> float:
        """
        Convert OpenWeatherMap AQI (1-5) to Indian AQI (0-500) scale
        OWM: 1=Good, 2=Fair, 3=Moderate, 4=Poor, 5=Very Poor
        """
        mapping = {
            1: 25,    # Good -> ~25
            2: 75,    # Fair -> ~75
            3: 150,   # Moderate -> ~150
            4: 250,   # Poor -> ~250
            5: 400    # Very Poor -> ~400
        }
        return mapping.get(owm_aqi, 100)
    
    def _safe_float(self, value: Any) -> Optional[float]:
        """Safely convert value to float"""
        if value is None:
            return None
        try:
            return float(value)
        except (ValueError, TypeError):
            return None
    
    def get_city_coordinates(self, city: str) -> Optional[tuple]:
        """Get coordinates for a city from predefined list"""
        return self.INDIAN_CITIES.get(city)
    
    async def geocode_city(self, city_name: str, country: str = "IN") -> Optional[Dict[str, Any]]:
        """
        Search for any city using OpenWeatherMap Geo API
        Returns city info with coordinates
        """
        if not self.owm_api_key:
            logger.warning("OpenWeatherMap API key not configured")
            return None
        
        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    "http://api.openweathermap.org/geo/1.0/direct",
                    params={
                        "q": f"{city_name},{country}",
                        "limit": 5,
                        "appid": self.owm_api_key
                    },
                    timeout=30.0
                )
                response.raise_for_status()
                data = response.json()
                
                if data and len(data) > 0:
                    # Return the first match (most relevant)
                    result = data[0]
                    return {
                        "name": result.get("name"),
                        "local_name": result.get("local_names", {}).get("en", result.get("name")),
                        "state": result.get("state"),
                        "country": result.get("country"),
                        "latitude": result.get("lat"),
                        "longitude": result.get("lon")
                    }
                
                return None
        except httpx.HTTPError as e:
            logger.error(f"Geocoding API error: {e}")
            return None
    
    async def search_cities(self, query: str, country: str = "IN") -> List[Dict[str, Any]]:
        """
        Search for cities matching a query
        Returns list of matching cities with coordinates
        """
        if not self.owm_api_key:
            logger.warning("OpenWeatherMap API key not configured")
            return []
        
        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    "http://api.openweathermap.org/geo/1.0/direct",
                    params={
                        "q": f"{query},{country}",
                        "limit": 10,
                        "appid": self.owm_api_key
                    },
                    timeout=30.0
                )
                response.raise_for_status()
                data = response.json()
                
                results = []
                for item in data:
                    results.append({
                        "name": item.get("name"),
                        "state": item.get("state"),
                        "country": item.get("country"),
                        "latitude": item.get("lat"),
                        "longitude": item.get("lon")
                    })
                
                return results
        except httpx.HTTPError as e:
            logger.error(f"City search API error: {e}")
            return []
    
    async def fetch_aqi_for_any_city(self, city_name: str) -> Optional[Dict[str, Any]]:
        """
        Fetch AQI for any city by name (searches coordinates first)
        """
        # First check if it's a predefined city
        coords = self.INDIAN_CITIES.get(city_name)
        
        if not coords:
            # Geocode the city
            geo_result = await self.geocode_city(city_name)
            if not geo_result:
                return None
            coords = (geo_result["latitude"], geo_result["longitude"])
            city_name = geo_result["name"]  # Use the official name
        
        lat, lon = coords
        data = await self.fetch_openweathermap_current(lat, lon)
        
        if data:
            data["city"] = city_name
            data["latitude"] = lat
            data["longitude"] = lon
        
        return data


# Singleton instance
api_fetcher = APIFetcher()

