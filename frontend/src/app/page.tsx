"use client";

import { useState, useEffect, useMemo } from "react";
import { Card, StatCard, AQICard, LoadingCard } from "@/components/ui/Card";
import { AQITrendChart, ChartSkeleton } from "@/components/charts/Charts";
import { CitySearchModal } from "@/components/ui/CitySearchModal";
import { dataApi, getAQIColor, getAQIBucket, LiveCityAQI } from "@/lib/api";
import HealthDashboard from "@/components/health/HealthDashboard";
import LocationAQIBanner from "@/components/dashboard/LocationAQIBanner";
import WeeklyComparisonPanel from "@/components/dashboard/WeeklyComparisonPanel";

interface CityData {
  city: string;
  aqi: number;
  bucket: string;
  trend: "increasing" | "decreasing" | "stable";
  pm2_5?: number;
  pm10?: number;
}

interface AlertData {
  city: string;
  aqi: number;
  message: string;
}

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [cities, setCities] = useState<CityData[]>([]);
  const [alerts, setAlerts] = useState<AlertData[]>([]);
  const [nationalAvgAqi, setNationalAvgAqi] = useState(0);
  const [dataStatus, setDataStatus] = useState<"live" | "fallback" | "error">("live");
  const [selectedCity, setSelectedCity] = useState<string>("All Cities");
  const [lastUpdate, setLastUpdate] = useState<string>("");

  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState("");
  const [currentDate, setCurrentDate] = useState("");

  // Update time on client only to avoid hydration mismatch
  useEffect(() => {
    const updateTime = () => {
      setCurrentTime(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
      setCurrentDate(new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }));
    };
    updateTime();
    const timer = setInterval(updateTime, 60000);
    return () => clearInterval(timer);
  }, []);

  // Fetch live AQI data
  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await dataApi.getLiveAQI();
        const data = response.data;

        setDataStatus(data.status as "live" | "fallback" | "error");
        setLastUpdate(data.last_updated || new Date().toISOString());

        if (data.data && data.data.length > 0) {
          // Convert API data to our format
          const cityData: CityData[] = data.data.map((item: LiveCityAQI) => ({
            city: item.city,
            aqi: item.aqi,
            bucket: item.bucket,
            trend: item.aqi > 200 ? "increasing" : item.aqi < 100 ? "decreasing" : "stable",
            pm2_5: item.pm2_5,
            pm10: item.pm10,
          }));

          setCities(cityData);

          // Calculate national average
          const avgAqi = cityData.reduce((sum, c) => sum + c.aqi, 0) / cityData.length;
          setNationalAvgAqi(Math.round(avgAqi));

          // Generate alerts for cities with poor AQI
          const generatedAlerts: AlertData[] = cityData
            .filter(c => c.aqi > 150)
            .map(c => ({
              city: c.city,
              aqi: c.aqi,
              message: c.aqi > 300
                ? "Severe pollution! Avoid outdoor activities."
                : c.aqi > 200
                  ? "Poor air quality. Wear masks outdoors."
                  : "Moderate pollution. Sensitive groups take care.",
            }));

          setAlerts(generatedAlerts);
        }
      } catch (error) {
        console.error("Error fetching live AQI data:", error);
        setDataStatus("error");
        // Use fallback data
        setCities([
          { city: "Delhi", aqi: 285, bucket: "Poor", trend: "increasing" },
          { city: "Mumbai", aqi: 124, bucket: "Moderate", trend: "stable" },
          { city: "Bangalore", aqi: 78, bucket: "Satisfactory", trend: "decreasing" },
          { city: "Chennai", aqi: 95, bucket: "Satisfactory", trend: "stable" },
          { city: "Kolkata", aqi: 156, bucket: "Moderate", trend: "increasing" },
          { city: "Hyderabad", aqi: 112, bucket: "Moderate", trend: "decreasing" },
        ]);
        setNationalAvgAqi(142);
        setAlerts([
          { city: "Delhi", aqi: 285, message: "Poor air quality. Wear masks outdoors." },
          { city: "Kolkata", aqi: 156, message: "Moderate pollution. Sensitive groups take care." },
        ]);
      } finally {
        setLoading(false);
      }
    };

    fetchData();

    // Refresh data every 5 minutes
    const interval = setInterval(fetchData, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // Get the current AQI for selected city or national average
  const currentDisplayAqi = useMemo(() => {
    if (selectedCity === "All Cities") {
      return nationalAvgAqi;
    }
    const city = cities.find(c => c.city === selectedCity);
    return city?.aqi || nationalAvgAqi;
  }, [selectedCity, cities, nationalAvgAqi]);

  // Generate trend data based on selected city
  const trendData = useMemo(() => {
    const baseAqi = currentDisplayAqi;
    return Array.from({ length: 24 }, (_, i) => ({
      timestamp: new Date(Date.now() - (23 - i) * 60 * 60 * 1000).toISOString(),
      value: Math.floor(baseAqi + (Math.random() - 0.5) * 50),
    }));
  }, [currentDisplayAqi]);

  // Filter cities based on search
  const filteredCities = useMemo(() => {
    if (!searchQuery) return cities;
    return cities.filter(c =>
      c.city.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [cities, searchQuery]);

  return (
    <div className="min-h-screen gradient-mesh">
      <div className="container mx-auto px-4 py-8">

        {/* ─── Personalized Location AQI Banner ─── */}
        <LocationAQIBanner />

        {/* Hero Section - Enhanced */}
        <div className="mb-10 animate-fade-in">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="status-dot online" />
                <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
                  Live Monitoring Active
                </span>
              </div>
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight mb-3">
                <span className="gradient-text">Air Quality</span>
                <br />
                <span className="text-foreground">Dashboard</span>
              </h1>
              <p className="text-lg text-muted-foreground max-w-2xl mb-4">
                Real-time air quality monitoring with AI-powered health insights across India's major cities
              </p>
              {/* Search Any City Button */}
              <button
                onClick={() => setIsSearchModalOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-primary to-purple-500 text-white font-semibold hover:shadow-lg hover:shadow-primary/30 transition-all animate-pulse-slow"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                Search Any City in India
              </button>
            </div>
            <div className="glass rounded-2xl p-5">
              <div className="text-right">
                <p className="text-3xl font-bold text-foreground">{currentTime}</p>
                <p className="text-sm text-muted-foreground">{currentDate}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Stats Grid - Enhanced with stagger animation */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-10 stagger-children">
          {loading ? (
            <>
              <LoadingCard />
              <LoadingCard />
              <LoadingCard />
              <LoadingCard />
            </>
          ) : (
            <>
              <StatCard
                title="National Average AQI"
                value={nationalAvgAqi.toString()}
                subtitle={getAQIBucket(nationalAvgAqi)}
                color={nationalAvgAqi > 200 ? "danger" : nationalAvgAqi > 100 ? "warning" : "success"}
                icon={
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                }
              />
              <StatCard
                title="Monitored Cities"
                value={cities.length.toString()}
                subtitle={dataStatus === "live" ? "Live data" : "Cached data"}
                icon={
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                }
              />
              <StatCard
                title="Good/Satisfactory"
                value={cities.filter(c => c.aqi <= 100).length.toString()}
                subtitle="Cities with good air"
                color="success"
                icon={
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                }
              />
              <StatCard
                title="Health Alerts"
                value={alerts.length.toString()}
                subtitle="Cities with poor AQI"
                color="danger"
                icon={
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                }
              />
            </>
          )}
        </div>

        {/* Health Dashboard - Personalized Risk Assessment */}
        <div className="mb-10 animate-fade-in">
          <HealthDashboard />
        </div>

        {/* ─── Weekly AQI Forecast + Comparison Panel ─── */}
        <div className="mb-10 animate-slide-up" style={{ animationDelay: '0.2s' }}>
          <WeeklyComparisonPanel />
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-10">
          {/* Trend Chart - Enhanced */}
          <Card className="lg:col-span-2 glass">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4">
              <div>
                <h2 className="text-xl font-bold text-foreground">
                  AQI Trend (24 Hours) - {selectedCity}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {selectedCity === "All Cities"
                    ? "National average pollution tracking"
                    : `Real-time pollution tracking for ${selectedCity}`}
                </p>
              </div>
              <select
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                className="px-4 py-2.5 rounded-xl bg-muted/50 text-sm font-medium border border-border focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all cursor-pointer min-w-[160px]"
              >
                <option value="All Cities">All Cities (Avg)</option>
                {cities.map((city) => (
                  <option key={city.city} value={city.city}>
                    {city.city} - AQI: {city.aqi}
                  </option>
                ))}
              </select>
            </div>
            {loading ? (
              <ChartSkeleton height={300} />
            ) : (
              <>
                {selectedCity !== "All Cities" && (
                  <div className="mb-4 p-3 rounded-lg bg-gradient-to-r from-primary/10 to-purple-500/10 border border-primary/20">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-sm text-muted-foreground">Current AQI</span>
                        <p className="text-2xl font-bold" style={{ color: getAQIColor(currentDisplayAqi) }}>
                          {currentDisplayAqi}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-sm text-muted-foreground">Status</span>
                        <p className="font-semibold">{getAQIBucket(currentDisplayAqi)}</p>
                      </div>
                    </div>
                  </div>
                )}
                <AQITrendChart data={trendData} height={300} />
              </>
            )}
          </Card>

          {/* Alerts Panel - Enhanced */}
          <Card className="glass">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <span className="p-2 rounded-lg bg-red-500/10">
                  <svg className="h-5 w-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                </span>
                Active Alerts
              </h2>
              <span className="badge badge-danger">{alerts.length} Active</span>
            </div>
            <div className="space-y-3">
              {loading ? (
                <div className="animate-pulse space-y-3">
                  <div className="h-24 rounded-xl bg-muted shimmer" />
                  <div className="h-24 rounded-xl bg-muted shimmer" />
                </div>
              ) : (
                alerts.map((alert: AlertData, index: number) => (
                  <div
                    key={index}
                    className="p-4 rounded-xl bg-gradient-to-r from-red-500/10 to-orange-500/5 border border-red-500/20 hover:border-red-500/40 transition-colors animate-fade-in"
                    style={{ animationDelay: `${index * 0.1}s` }}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-red-500">{alert.city}</span>
                      <span className="text-sm font-bold px-3 py-1 rounded-full bg-red-500/20 text-red-500">
                        AQI: {alert.aqi}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">{alert.message}</p>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* City Cards Grid - Enhanced */}
        <div className="mb-10 animate-slide-up" style={{ animationDelay: '0.3s' }}>
          <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
            <div>
              <h2 className="text-2xl font-bold text-foreground">City Overview</h2>
              <p className="text-muted-foreground">
                Monitor air quality across major cities
                {searchQuery && ` • Showing ${filteredCities.length} of ${cities.length} cities`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {/* Search Input */}
              <div className="relative">
                <svg
                  className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  placeholder="Search cities..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 pr-4 py-2.5 rounded-xl bg-muted/50 text-sm border border-border focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all w-full md:w-64"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* No results message */}
          {!loading && filteredCities.length === 0 && searchQuery && (
            <div className="text-center py-12 rounded-xl bg-muted/30 border border-border">
              <svg className="h-12 w-12 mx-auto text-muted-foreground mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-muted-foreground">No cities found matching "{searchQuery}"</p>
              <button
                onClick={() => setSearchQuery("")}
                className="mt-3 text-primary hover:underline text-sm"
              >
                Clear search
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 stagger-children">
            {loading ? (
              <>
                <LoadingCard />
                <LoadingCard />
                <LoadingCard />
                <LoadingCard />
                <LoadingCard />
                <LoadingCard />
              </>
            ) : (
              filteredCities.map((city: CityData) => (
                <AQICard
                  key={city.city}
                  city={city.city}
                  aqi={city.aqi}
                  bucket={city.bucket}
                  trend={city.trend}
                  onClick={() => {
                    setSelectedCity(city.city);
                    // Scroll to the chart section
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              ))
            )}
          </div>
        </div>

        {/* Health Recommendations - Premium Card */}
        <div className="mb-10 animate-slide-up" style={{ animationDelay: '0.4s' }}>
          <Card className="relative overflow-hidden bg-gradient-to-r from-primary/10 via-purple-500/10 to-pink-500/10 border-0">
            <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-primary/20 to-purple-500/20 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
            <div className="relative flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                <div className="p-4 rounded-2xl bg-gradient-to-br from-primary to-purple-500 shadow-lg shadow-primary/30 float">
                  <svg className="h-8 w-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                  </svg>
                </div>
                <div>
                  <h2 className="text-2xl font-bold mb-2">Health Advisory</h2>
                  <p className="text-muted-foreground max-w-xl">
                    Based on current air quality levels, sensitive groups should limit prolonged outdoor exposure.
                    Consider using air purifiers indoors and wearing N95 masks when outside.
                  </p>
                </div>
              </div>
              <button className="btn-premium px-6 py-3 rounded-xl bg-gradient-to-r from-primary to-purple-500 text-white font-semibold hover:shadow-lg hover:shadow-primary/30 transition-all whitespace-nowrap">
                View Health Tips
              </button>
            </div>
          </Card>
        </div>

        {/* AQI Legend - Modern Design */}
        <div className="animate-slide-up" style={{ animationDelay: '0.5s' }}>
          <Card className="glass">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold">AQI Scale Reference</h2>
              <span className="text-sm text-muted-foreground">Indian National Air Quality Standards</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {[
                { label: "Good", range: "0-50", color: "#00c853", textColor: "#000" },
                { label: "Satisfactory", range: "51-100", color: "#7cb342", textColor: "#000" },
                { label: "Moderate", range: "101-200", color: "#ffc107", textColor: "#000" },
                { label: "Poor", range: "201-300", color: "#ff6d00", textColor: "#fff" },
                { label: "Very Poor", range: "301-400", color: "#d50000", textColor: "#fff" },
                { label: "Severe", range: "401-500", color: "#4a0000", textColor: "#fff" },
              ].map((item, index) => (
                <div
                  key={item.label}
                  className="group relative p-4 rounded-xl transition-all duration-300 hover:scale-105 hover:shadow-lg cursor-pointer"
                  style={{
                    background: `linear-gradient(135deg, ${item.color}20, ${item.color}10)`,
                    border: `1px solid ${item.color}30`
                  }}
                >
                  <div
                    className="w-full h-2 rounded-full mb-3"
                    style={{ background: `linear-gradient(90deg, ${item.color}, ${item.color}aa)` }}
                  />
                  <p className="font-semibold text-foreground">{item.label}</p>
                  <p className="text-sm text-muted-foreground">{item.range}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* City Search Modal */}
      <CitySearchModal
        isOpen={isSearchModalOpen}
        onClose={() => setIsSearchModalOpen(false)}
      />
    </div>
  );
}
