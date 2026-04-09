"use client";

import { useState, useEffect } from "react";
import { dataApi, getAQIColor, UserLocationAQI } from "@/lib/api";

interface PollutantCardProps {
  label: string;
  value: number;
  unit: string;
  color?: string;
}

function PollutantCard({ label, value, unit, color }: PollutantCardProps) {
  return (
    <div
      className="flex flex-col items-center justify-center p-3 rounded-xl transition-all duration-300 hover:scale-105"
      style={{
        background: "rgba(255,255,255,0.08)",
        border: "1px solid rgba(255,255,255,0.15)",
        backdropFilter: "blur(8px)",
      }}
    >
      <span
        className="text-xl font-bold"
        style={{ color: color || "white" }}
      >
        {value}
      </span>
      <span className="text-xs text-white/60 mt-0.5">{unit}</span>
      <span className="text-xs font-semibold text-white/80 mt-1">{label}</span>
    </div>
  );
}

function AQIGauge({ aqi, color }: { aqi: number; color: string }) {
  const clampedAqi = Math.min(aqi, 500);
  const percentage = (clampedAqi / 500) * 100;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (percentage / 100) * circumference * 0.75;
  const rotation = -135;

  return (
    <div className="relative flex items-center justify-center" style={{ width: 160, height: 160 }}>
      <svg width="160" height="160" viewBox="0 0 160 160">
        {/* Background arc */}
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="12"
          strokeDasharray={`${circumference * 0.75} ${circumference}`}
          strokeDashoffset="0"
          strokeLinecap="round"
          transform={`rotate(${rotation} 80 80)`}
        />
        {/* Animated colored arc */}
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeDasharray={`${circumference * 0.75} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          transform={`rotate(${rotation} 80 80)`}
          style={{
            filter: `drop-shadow(0 0 8px ${color}80)`,
            transition: "stroke-dashoffset 1.2s cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
        {/* Glow dot at edge */}
        <circle
          cx="80"
          cy="80"
          r="5"
          fill={color}
          style={{ filter: `drop-shadow(0 0 6px ${color})` }}
          transform={`rotate(${rotation + (percentage / 100) * 270} 80 80) translate(0 -${radius})`}
        />
      </svg>
      {/* AQI Value in center */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-black text-white leading-none">{aqi}</span>
        <span className="text-xs text-white/60 font-medium">AQI</span>
      </div>
    </div>
  );
}

function getBannerGradient(aqi: number): string {
  if (aqi <= 50) return "from-emerald-900/90 via-green-800/80 to-teal-900/90";
  if (aqi <= 100) return "from-lime-900/90 via-green-700/80 to-emerald-900/90";
  if (aqi <= 200) return "from-yellow-900/90 via-amber-800/80 to-orange-900/90";
  if (aqi <= 300) return "from-orange-900/90 via-red-800/80 to-rose-900/90";
  if (aqi <= 400) return "from-red-950/90 via-red-800/80 to-rose-900/90";
  return "from-purple-950/90 via-red-900/80 to-slate-900/90";
}

function getAQIStatusEmoji(aqi: number): string {
  if (aqi <= 50) return "😊";
  if (aqi <= 100) return "🙂";
  if (aqi <= 200) return "😐";
  if (aqi <= 300) return "😷";
  if (aqi <= 400) return "🤧";
  return "☠️";
}

export default function LocationAQIBanner() {
  const [user, setUser] = useState<{ username: string; location?: string } | null>(null);
  const [aqiData, setAqiData] = useState<UserLocationAQI | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState(true);

  // Get user from local storage
  useEffect(() => {
    const readUser = () => {
      const stored = localStorage.getItem("user");
      if (stored) {
        try {
          setUser(JSON.parse(stored));
        } catch {
          setUser(null);
        }
      } else {
        setUser(null);
      }
    };
    readUser();
    window.addEventListener("auth-change", readUser);
    window.addEventListener("storage", readUser);
    return () => {
      window.removeEventListener("auth-change", readUser);
      window.removeEventListener("storage", readUser);
    };
  }, []);

  // Fetch AQI when user location is known
  useEffect(() => {
    if (!user?.location) {
      setAqiData(null);
      return;
    }
    const fetchAqi = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await dataApi.getUserLocationAQI(user.location!);
        setAqiData(res.data);
      } catch (e: unknown) {
        const err = e as { response?: { data?: { detail?: string } }; message?: string };
        setError(err?.response?.data?.detail || "Failed to fetch AQI for your location");
      } finally {
        setLoading(false);
      }
    };
    fetchAqi();
  }, [user?.location]);

  // Not logged in → show subtle prompt
  if (!user) {
    return (
      <div className="mb-8 animate-fade-in">
        <div
          className="rounded-2xl p-5 flex items-center gap-4"
          style={{
            background: "linear-gradient(135deg, rgba(99,102,241,0.12), rgba(139,92,246,0.08))",
            border: "1px solid rgba(99,102,241,0.2)",
          }}
        >
          <div className="p-3 rounded-xl" style={{ background: "rgba(99,102,241,0.15)" }}>
            <svg className="h-6 w-6 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <div className="flex-1">
            <p className="font-semibold text-foreground">Personalized AQI for Your City</p>
            <p className="text-sm text-muted-foreground">
              <a href="/login" className="text-primary hover:underline font-medium">Login</a> or{" "}
              <a href="/register" className="text-primary hover:underline font-medium">Register</a>{" "}
              to see live AQI data personalized for your city
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Logged in but no location set
  if (user && !user.location) {
    return (
      <div className="mb-8 animate-fade-in">
        <div
          className="rounded-2xl p-5 flex items-center gap-4"
          style={{
            background: "linear-gradient(135deg, rgba(245,158,11,0.12), rgba(249,115,22,0.08))",
            border: "1px solid rgba(245,158,11,0.2)",
          }}
        >
          <div className="p-3 rounded-xl" style={{ background: "rgba(245,158,11,0.15)" }}>
            <svg className="h-6 w-6 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div className="flex-1">
            <p className="font-semibold text-foreground">No location set on your profile</p>
            <p className="text-sm text-muted-foreground">
              Add your city in{" "}
              <a href="/profile" className="text-primary hover:underline font-medium">Profile Settings</a>{" "}
              to see personalized AQI data
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!visible) return null;

  const color = aqiData ? getAQIColor(aqiData.aqi) : "#94a3b8";
  const gradient = aqiData ? getBannerGradient(aqiData.aqi) : "from-slate-900/80 to-slate-800/80";

  return (
    <div className="mb-8 animate-fade-in">
      <div
        className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${gradient}`}
        style={{
          border: `1px solid ${color}30`,
          boxShadow: `0 0 40px ${color}20, 0 4px 24px rgba(0,0,0,0.3)`,
        }}
      >
        {/* Background blobs */}
        <div
          className="absolute top-0 right-0 w-80 h-80 rounded-full opacity-20 blur-3xl"
          style={{ background: color, transform: "translate(40%, -40%)" }}
        />
        <div
          className="absolute bottom-0 left-20 w-56 h-56 rounded-full opacity-10 blur-2xl"
          style={{ background: color, transform: "translateY(40%)" }}
        />

        {/* Dismiss button */}
        <button
          onClick={() => setVisible(false)}
          className="absolute top-4 right-4 z-10 p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-all"
          aria-label="Dismiss banner"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div className="relative z-10 p-6">
          {/* Header Row */}
          <div className="flex items-center gap-2 mb-5">
            <div
              className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
              style={{ background: "rgba(255,255,255,0.15)", color: "white" }}
            >
              <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: color }} />
              Live · Your Location
            </div>
            <span className="text-white/60 text-sm">
              Welcome back, <span className="text-white font-semibold">{user.username}</span>
            </span>
          </div>

          {/* Main Content */}
          {loading ? (
            <div className="flex items-center justify-center py-12 gap-3">
              <svg className="animate-spin h-6 w-6 text-white/60" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              <span className="text-white/60 text-sm">Fetching AQI for {user.location}...</span>
            </div>
          ) : error ? (
            <div className="py-6 text-center">
              <p className="text-white/60 text-sm">{error}</p>
              <p className="text-white/40 text-xs mt-1">City: {user.location}</p>
            </div>
          ) : aqiData ? (
            <div className="flex flex-col lg:flex-row lg:items-center gap-6">
              {/* Left: Gauge + City */}
              <div className="flex flex-col items-center gap-3 flex-shrink-0">
                <AQIGauge aqi={aqiData.aqi} color={color} />
                <div className="text-center">
                  <div className="flex items-center gap-2 justify-center">
                    <svg className="h-4 w-4 text-white/70" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <h2 className="text-xl font-bold text-white">{aqiData.city}</h2>
                    <span className="text-lg">{getAQIStatusEmoji(aqiData.aqi)}</span>
                  </div>
                  <span
                    className="inline-block mt-1 px-3 py-0.5 rounded-full text-xs font-bold"
                    style={{ background: `${color}30`, color, border: `1px solid ${color}50` }}
                  >
                    {aqiData.bucket}
                  </span>
                </div>
              </div>

              {/* Right: Pollutant Grid */}
              <div className="flex-1">
                <p className="text-white/60 text-xs font-medium uppercase tracking-widest mb-3">
                  Pollutant Breakdown
                </p>
                <div className="grid grid-cols-4 sm:grid-cols-4 md:grid-cols-7 gap-2">
                  <PollutantCard label="PM2.5" value={aqiData.pm2_5} unit="µg/m³" color={aqiData.pm2_5 > 60 ? "#f97316" : "#86efac"} />
                  <PollutantCard label="PM10" value={aqiData.pm10} unit="µg/m³" color={aqiData.pm10 > 100 ? "#f97316" : "#86efac"} />
                  <PollutantCard label="NO₂" value={aqiData.no2} unit="µg/m³" color={aqiData.no2 > 80 ? "#fb923c" : "#6ee7b7"} />
                  <PollutantCard label="SO₂" value={aqiData.so2} unit="µg/m³" color={aqiData.so2 > 80 ? "#fb923c" : "#6ee7b7"} />
                  <PollutantCard label="O₃" value={aqiData.o3} unit="µg/m³" color={aqiData.o3 > 100 ? "#fbbf24" : "#67e8f9"} />
                  <PollutantCard label="CO" value={aqiData.co} unit="µg/m³" color={aqiData.co > 4000 ? "#ef4444" : "#a5f3fc"} />
                  <PollutantCard label="NH₃" value={aqiData.nh3} unit="µg/m³" color="#c4b5fd" />
                </div>

                {/* Timestamp */}
                <p className="text-white/40 text-xs mt-3">
                  Last updated:{" "}
                  {aqiData.timestamp
                    ? new Date(aqiData.timestamp).toLocaleString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                        day: "2-digit",
                        month: "short",
                      })
                    : "Just now"}
                  {" · "}Source: {aqiData.source === "waqi" ? "Official Ground Station (WAQI)" : "OpenWeatherMap"}
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
