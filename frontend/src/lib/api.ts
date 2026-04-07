import axios from "axios";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const api = axios.create({
    baseURL: `${API_BASE_URL}/api`,
    headers: {
        "Content-Type": "application/json",
    },
});

// Add auth token to requests
api.interceptors.request.use((config) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// Handle auth errors (for admin operations only)
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            // Only clear admin token, don't redirect regular users
            if (typeof window !== "undefined") {
                localStorage.removeItem("token");
                localStorage.removeItem("user");
            }
        }
        return Promise.reject(error);
    }
);

// API Types
export interface DashboardStats {
    total_cities: number;
    total_stations: number;
    avg_national_aqi: number;
    cities_with_severe_aqi: number;
    last_updated: string;
}

export interface CityAnalytics {
    city: string;
    current_aqi: number;
    current_bucket: string;
    avg_aqi_24h: number;
    avg_aqi_7d: number;
    trend: string;
    dominant_pollutant: string;
    health_risk: string;
}

export interface AQIPrediction {
    city: string;
    timestamp: string;
    predicted_aqi: number;
    predicted_bucket: string;
    confidence: number;
    prediction_date: string;
    model_version: string;
}

export interface ForecastResponse {
    city: string;
    forecasts: AQIPrediction[];
    generated_at: string;
}

export interface HealthRiskPrediction {
    city: string;
    timestamp: string;
    risk_level: string;
    risk_score: number;
    contributing_factors: string[];
    recommendations: string[];
}

export interface ModelMetrics {
    model_type: string;
    accuracy?: number;
    r2_score?: number;
    rmse?: number;
    trained_at: string;
    features_used: string[];
}

export interface MLStatusResponse {
    status: string;
    details: any;
}

export interface MLForecastResponse {
    city: string;
    model_used: string;
    forecast: {
        timestamp: string;
        hours_ahead: number;
        predicted_aqi: number;
        aqi_bucket: string;
        confidence: number;
    }[];
    message?: string;
}

export interface TimeSeriesData {
    city: string;
    pollutant: string;
    data: { timestamp: string; value: number }[];
}

// API Functions
export const dataApi = {
    getDashboardStats: () => api.get<DashboardStats>("/data/dashboard-stats"),

    getCities: () => api.get<{ cities: string[] }>("/data/cities"),

    getCityCurrent: (city: string) =>
        api.get<CityAnalytics>(`/data/city/${encodeURIComponent(city)}/current`),

    getCityHistory: (city: string, days = 7, pollutant = "AQI") =>
        api.get<TimeSeriesData>(`/data/city/${encodeURIComponent(city)}/history`, {
            params: { days, pollutant },
        }),

    getCityPollutants: (city: string) =>
        api.get(`/data/city/${encodeURIComponent(city)}/pollutants`),

    getStations: () => api.get("/data/stations"),

    exportCityData: (city: string, days = 30, format = "csv") =>
        api.get(`/data/export/${encodeURIComponent(city)}`, {
            params: { days, format },
            responseType: format === "csv" ? "blob" : "json",
        }),

    // Live AQI data from OpenWeatherMap
    getLiveAQI: () => api.get<LiveAQIResponse>("/data/live-aqi"),

    getLiveCityAQI: (city: string) =>
        api.get<LiveCityAQI>(`/data/live-aqi/${encodeURIComponent(city)}`),

    // Search for any city in India
    searchCities: (query: string) =>
        api.get<CitySearchResponse>(`/data/search-city`, {
            params: { query },
        }),

    // Get AQI for any city by name (not just predefined ones)
    searchAndGetAQI: (cityName: string) =>
        api.get<SearchAQIResponse>(`/data/search-aqi/${encodeURIComponent(cityName)}`),

    // Get live AQI + all pollutants for user's registered city
    getUserLocationAQI: (city: string) =>
        api.get<UserLocationAQI>(`/data/user-location-aqi`, { params: { city } }),

    // Get past 7 days + next 7 days AQI forecast comparison for a city
    getWeeklyComparison: (city: string) =>
        api.get<WeeklyComparisonData>(`/data/weekly-comparison`, { params: { city } }),
};

// City Search Types
export interface CitySearchResult {
    name: string;
    state?: string;
    country: string;
    latitude: number;
    longitude: number;
}

export interface CitySearchResponse {
    status: string;
    message: string;
    cities: CitySearchResult[];
}

export interface SearchAQIResponse {
    status: string;
    city: string;
    aqi: number;
    bucket: string;
    pm2_5: number;
    pm10: number;
    no2: number;
    so2: number;
    o3: number;
    co: number;
    nh3: number;
    latitude: number;
    longitude: number;
    timestamp: string;
    source: string;
}

// Live AQI Types
export interface LiveCityAQI {
    city: string;
    aqi: number;
    bucket: string;
    pm2_5: number;
    pm10: number;
    no2: number;
    so2: number;
    o3: number;
    co: number;
    nh3?: number;
    latitude: number;
    longitude: number;
    timestamp: string;
    source: string;
}

// User Location AQI (personalized city AQI with all pollutants)
export interface UserLocationAQI {
    status: string;
    city: string;
    aqi: number;
    bucket: string;
    pm2_5: number;
    pm10: number;
    no2: number;
    so2: number;
    o3: number;
    co: number;
    nh3: number;
    latitude: number;
    longitude: number;
    timestamp: string;
    source: string;
}

// Weekly Comparison (past 7 days + next 7 days forecast)
export interface WeeklyDayData {
    date: string;
    day_label: string;
    aqi: number;
    bucket: string;
    type: "historical" | "forecast";
    confidence?: number;
}

export interface WeeklyComparisonData {
    status: string;
    city: string;
    current_aqi: number;
    current_bucket: string;
    past_7_days: WeeklyDayData[];
    next_7_days: WeeklyDayData[];
    generated_at: string;
}

export interface LiveAQIResponse {
    status: string;
    message: string;
    last_updated?: string;
    data: LiveCityAQI[];
}

export const predictionsApi = {
    getForecast: (city: string, hours = 24) =>
        api.get<ForecastResponse>(`/predictions/forecast/${encodeURIComponent(city)}`, {
            params: { hours },
        }),

    getHealthRisk: (city: string) =>
        api.get<HealthRiskPrediction>(`/predictions/health-risk/${encodeURIComponent(city)}`),

    getModelInfo: () => api.get("/predictions/model-info"),

    compareCities: (cities: string[]) =>
        api.get("/predictions/compare-cities", {
            params: { cities: cities.join(",") },
        }),

    getAlerts: (threshold = 200) =>
        api.get("/predictions/alerts", { params: { threshold } }),
};

export const authApi = {
    login: (username: string, password: string) =>
        api.post("/auth/login", new URLSearchParams({ username, password }), {
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
        }),

    getMe: () => api.get("/auth/me"),
};

export const mlApi = {
    trainModel: (modelType: "random_forest" | "linear_regression") =>
        api.post("/ml/train", null, { params: { model_type: modelType } }),

    getModelStatus: () => api.get<MLStatusResponse>("/ml/status"),

    getForecast: (city: string, hours = 24) =>
        api.get<MLForecastResponse>(`/ml/forecast/${encodeURIComponent(city)}`, {
            params: { hours }
        }),

    collectData: () => api.post("/ml/collect-data"),
};

// Helper to get AQI color
export function getAQIColor(aqi: number | undefined): string {
    if (aqi === undefined) return "#94a3b8";
    if (aqi <= 50) return "#00e400";
    if (aqi <= 100) return "#92d050";
    if (aqi <= 200) return "#ffff00";
    if (aqi <= 300) return "#ff7e00";
    if (aqi <= 400) return "#ff0000";
    return "#8b0000";
}

export function getAQIBucket(aqi: number | undefined): string {
    if (aqi === undefined) return "Unknown";
    if (aqi <= 50) return "Good";
    if (aqi <= 100) return "Satisfactory";
    if (aqi <= 200) return "Moderate";
    if (aqi <= 300) return "Poor";
    if (aqi <= 400) return "Very Poor";
    return "Severe";
}

export function getHealthRiskColor(risk: string): string {
    switch (risk.toLowerCase()) {
        case "low":
            return "#10b981";
        case "moderate":
            return "#f59e0b";
        case "high":
            return "#ef4444";
        case "severe":
            return "#7f1d1d";
        default:
            return "#94a3b8";
    }
}
