"use client";

import { useState, useEffect } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ReferenceArea,
  ResponsiveContainer,
  Area,
  AreaChart,
} from "recharts";
import { dataApi, getAQIColor, WeeklyComparisonData, WeeklyDayData } from "@/lib/api";

// ─── AQI Zone bands ──────────────────────────────────────────────────────────
const AQI_ZONES = [
  { y1: 0, y2: 50, fill: "#00c85308", label: "Good" },
  { y1: 51, y2: 100, fill: "#7cb34208", label: "Satisfactory" },
  { y1: 101, y2: 200, fill: "#ffc10710", label: "Moderate" },
  { y1: 201, y2: 300, fill: "#ff6d0012", label: "Poor" },
  { y1: 301, y2: 400, fill: "#d5000018", label: "Very Poor" },
  { y1: 401, y2: 500, fill: "#4a000020", label: "Severe" },
];

// ─── Custom Tooltip ──────────────────────────────────────────────────────────
function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;

  return (
    <div
      className="px-4 py-3 rounded-xl shadow-xl text-sm"
      style={{
        background: "rgba(15,15,25,0.95)",
        border: "1px solid rgba(255,255,255,0.1)",
        backdropFilter: "blur(12px)",
      }}
    >
      <p className="font-semibold text-white mb-2">{label}</p>
      {payload.map((entry: any, i: number) => (
        <div key={i} className="flex items-center gap-2 text-xs">
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: entry.color }} />
          <span className="text-white/60">{entry.name}:</span>
          <span className="font-bold" style={{ color: entry.color }}>
            AQI {entry.value}
          </span>
          {entry.payload?.bucket && (
            <span className="text-white/40">({entry.payload.bucket || entry.payload.forecast_bucket})</span>
          )}
          {entry.payload?.confidence && entry.name === "Next 7 Days" && (
            <span className="text-white/40">
              {Math.round(entry.payload.confidence * 100)}% conf.
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

// ─── Forecast Chart ──────────────────────────────────────────────────────────
function ForecastChart({ data }: { data: WeeklyDayData[] }) {
  const maxAqi = Math.max(...data.map((d) => d.aqi), 100);
  const yMax = Math.min(Math.ceil((maxAqi + 50) / 100) * 100, 500);

  const chartData = data.map((d) => ({
    name: d.day_label,
    aqi: d.aqi,
    bucket: d.bucket,
    confidence: d.confidence,
  }));

  return (
    <ResponsiveContainer width="100%" height={300}>
      <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
        <defs>
          <linearGradient id="forecastGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#818cf8" stopOpacity={0.3} />
            <stop offset="95%" stopColor="#818cf8" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />

        {/* AQI zone bands */}
        {AQI_ZONES.filter((z) => z.y1 < yMax).map((zone) => (
          <ReferenceArea
            key={zone.label}
            y1={zone.y1}
            y2={Math.min(zone.y2, yMax)}
            fill={zone.fill}
            fillOpacity={1}
          />
        ))}

        {/* Zone boundary lines */}
        {[50, 100, 200, 300, 400].filter((v) => v < yMax).map((v) => (
          <ReferenceLine
            key={v}
            y={v}
            stroke="rgba(255,255,255,0.06)"
            strokeDasharray="4 4"
          />
        ))}

        <XAxis
          dataKey="name"
          tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          domain={[0, yMax]}
          tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickCount={6}
        />
        <Tooltip content={<CustomTooltip />} />

        <Area
          type="monotone"
          dataKey="aqi"
          name="Forecast AQI"
          stroke="#818cf8"
          strokeWidth={2.5}
          fill="url(#forecastGrad)"
          dot={(props: any) => {
            const { cx, cy, payload } = props;
            const c = getAQIColor(payload.aqi);
            return (
              <circle
                key={`dot-${cx}-${cy}`}
                cx={cx}
                cy={cy}
                r={5}
                fill={c}
                stroke="rgba(255,255,255,0.3)"
                strokeWidth={1.5}
              />
            );
          }}
          activeDot={{ r: 7, fill: "#818cf8" }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ─── Comparison Chart ────────────────────────────────────────────────────────
function ComparisonChart({
  past,
  next,
}: {
  past: WeeklyDayData[];
  next: WeeklyDayData[];
}) {
  // Merge both into 14 data points with shared day index
  const allAqis = [...past.map((d) => d.aqi), ...next.map((d) => d.aqi)];
  const yMax = Math.min(Math.ceil((Math.max(...allAqis) + 60) / 100) * 100, 500);

  const pastChartData = past.map((d, i) => ({
    name: d.day_label,
    day_index: i,
    past_aqi: d.aqi,
    bucket: d.bucket,
  }));

  const nextChartData = next.map((d, i) => ({
    name: d.day_label,
    day_index: i,
    forecast_aqi: d.aqi,
    forecast_bucket: d.bucket,
    confidence: d.confidence,
  }));

  // For dual line we need a combined indexed series
  const maxLen = Math.max(past.length, next.length);
  const combined = Array.from({ length: maxLen }, (_, i) => ({
    index: i + 1,
    past_label: pastChartData[i]?.name ?? "",
    forecast_label: nextChartData[i]?.name ?? "",
    "Last 7 Days": pastChartData[i]?.past_aqi,
    "Next 7 Days": nextChartData[i]?.forecast_aqi,
    bucket: pastChartData[i]?.bucket,
    forecast_bucket: nextChartData[i]?.forecast_bucket,
    confidence: nextChartData[i]?.confidence,
  }));

  return (
    <ResponsiveContainer width="100%" height={320}>
      <LineChart data={combined} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
        <defs>
          <filter id="glow-past">
            <feGaussianBlur stdDeviation="2" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="glow-forecast">
            <feGaussianBlur stdDeviation="2" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />

        {/* AQI zone bands */}
        {AQI_ZONES.filter((z) => z.y1 < yMax).map((zone) => (
          <ReferenceArea
            key={zone.label}
            y1={zone.y1}
            y2={Math.min(zone.y2, yMax)}
            fill={zone.fill}
            fillOpacity={1}
          />
        ))}

        {[50, 100, 200, 300, 400].filter((v) => v < yMax).map((v) => (
          <ReferenceLine
            key={v}
            y={v}
            stroke="rgba(255,255,255,0.06)"
            strokeDasharray="4 4"
          />
        ))}

        <XAxis
          dataKey="index"
          tickFormatter={(v) => `Day ${v}`}
          tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          domain={[0, yMax]}
          tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickCount={6}
        />
        <Tooltip content={<CustomTooltip />} />
        <Legend
          wrapperStyle={{ fontSize: 12, color: "rgba(255,255,255,0.6)", paddingTop: 12 }}
        />

        {/* Past 7 days */}
        <Line
          type="monotone"
          dataKey="Last 7 Days"
          stroke="#34d399"
          strokeWidth={2.5}
          dot={(props: any) => {
            const { cx, cy, payload } = props;
            return payload["Last 7 Days"] !== undefined ? (
              <circle
                key={`past-${cx}-${cy}`}
                cx={cx}
                cy={cy}
                r={4}
                fill="#34d399"
                stroke="rgba(255,255,255,0.3)"
                strokeWidth={1.5}
              />
            ) : <circle key={`past-empty-${cx}-${cy}`} r={0} cx={cx} cy={cy} />;
          }}
          activeDot={{ r: 7, fill: "#34d399" }}
          connectNulls={false}
          filter="url(#glow-past)"
        />

        {/* Next 7 days forecast */}
        <Line
          type="monotone"
          dataKey="Next 7 Days"
          stroke="#818cf8"
          strokeWidth={2.5}
          strokeDasharray="6 3"
          dot={(props: any) => {
            const { cx, cy, payload } = props;
            return payload["Next 7 Days"] !== undefined ? (
              <circle
                key={`next-${cx}-${cy}`}
                cx={cx}
                cy={cy}
                r={4}
                fill="#818cf8"
                stroke="rgba(255,255,255,0.3)"
                strokeWidth={1.5}
              />
            ) : <circle key={`next-empty-${cx}-${cy}`} r={0} cx={cx} cy={cy} />;
          }}
          activeDot={{ r: 7, fill: "#818cf8" }}
          connectNulls={false}
          filter="url(#glow-forecast)"
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

// ─── AQI Legend Strip ────────────────────────────────────────────────────────
function AQILegendStrip() {
  const categories = [
    { label: "Good", range: "0–50", color: "#00c853" },
    { label: "Satisfactory", range: "51–100", color: "#7cb342" },
    { label: "Moderate", range: "101–200", color: "#ffc107" },
    { label: "Poor", range: "201–300", color: "#ff6d00" },
    { label: "Very Poor", range: "301–400", color: "#d50000" },
    { label: "Severe", range: "401+", color: "#4a0000" },
  ];
  return (
    <div className="flex flex-wrap gap-2 mt-3">
      {categories.map((c) => (
        <div key={c.label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />
          <span>
            {c.label} <span className="opacity-50">({c.range})</span>
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Summary Cards ───────────────────────────────────────────────────────────
function SummaryCards({ past, next }: { past: WeeklyDayData[]; next: WeeklyDayData[] }) {
  const pastAvg = Math.round(past.reduce((s, d) => s + d.aqi, 0) / past.length);
  const nextAvg = Math.round(next.reduce((s, d) => s + d.aqi, 0) / next.length);
  const trend = nextAvg > pastAvg ? "up" : nextAvg < pastAvg ? "down" : "stable";
  const trendDelta = Math.abs(nextAvg - pastAvg);
  const pastMax = Math.max(...past.map((d) => d.aqi));
  const nextMax = Math.max(...next.map((d) => d.aqi));

  const cards = [
    {
      title: "Past 7-Day Avg",
      value: pastAvg,
      sub: `Peak: ${pastMax}`,
      color: getAQIColor(pastAvg),
      icon: "📊",
    },
    {
      title: "Next 7-Day Forecast",
      value: nextAvg,
      sub: `Peak: ${nextMax}`,
      color: getAQIColor(nextAvg),
      icon: "🔮",
    },
    {
      title: "Trend",
      value: trend === "up" ? `↑ +${trendDelta}` : trend === "down" ? `↓ -${trendDelta}` : "→ Stable",
      sub: trend === "up" ? "AQI worsening" : trend === "down" ? "AQI improving" : "No major change",
      color: trend === "up" ? "#ef4444" : trend === "down" ? "#10b981" : "#94a3b8",
      icon: trend === "up" ? "⚠️" : trend === "down" ? "✅" : "📈",
    },
  ];

  return (
    <div className="grid grid-cols-3 gap-3 mb-5">
      {cards.map((card) => (
        <div
          key={card.title}
          className="p-4 rounded-xl text-center transition-all hover:scale-105"
          style={{
            background: `${card.color}10`,
            border: `1px solid ${card.color}25`,
          }}
        >
          <div className="text-xl mb-1">{card.icon}</div>
          <p className="text-xs text-muted-foreground mb-1">{card.title}</p>
          <p className="text-xl font-bold" style={{ color: card.color }}>
            {card.value}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">{card.sub}</p>
        </div>
      ))}
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────
interface WeeklyComparisonPanelProps {
  city?: string;
}

export default function WeeklyComparisonPanel({ city }: WeeklyComparisonPanelProps) {
  const [activeTab, setActiveTab] = useState<"forecast" | "compare">("forecast");
  const [data, setData] = useState<WeeklyComparisonData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [effectiveCity, setEffectiveCity] = useState<string>("");

  // Resolve city from prop or logged-in user
  useEffect(() => {
    if (city) {
      setEffectiveCity(city);
      return;
    }
    const stored = localStorage.getItem("user");
    if (stored) {
      try {
        const u = JSON.parse(stored);
        if (u?.location) setEffectiveCity(u.location);
        else setEffectiveCity("Delhi"); // fallback
      } catch {
        setEffectiveCity("Delhi");
      }
    } else {
      setEffectiveCity("Delhi"); // Public fallback
    }

    const onAuth = () => {
      const s = localStorage.getItem("user");
      if (s) {
        try {
          const u = JSON.parse(s);
          setEffectiveCity(u?.location || "Delhi");
        } catch {
          setEffectiveCity("Delhi");
        }
      } else {
        setEffectiveCity("Delhi");
      }
    };
    window.addEventListener("auth-change", onAuth);
    window.addEventListener("storage", onAuth);
    return () => {
      window.removeEventListener("auth-change", onAuth);
      window.removeEventListener("storage", onAuth);
    };
  }, [city]);

  // Fetch weekly data when city changes
  useEffect(() => {
    if (!effectiveCity) return;
    const fetch = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await dataApi.getWeeklyComparison(effectiveCity);
        setData(res.data);
      } catch (e: unknown) {
        const err = e as { response?: { data?: { detail?: string } }; message?: string };
        setError(err?.response?.data?.detail || "Failed to load weekly data");
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [effectiveCity]);

  return (
    <div
      className="rounded-2xl p-6 animate-fade-in"
      style={{
        background: "rgba(255,255,255,0.03)",
        border: "1px solid rgba(255,255,255,0.08)",
        backdropFilter: "blur(10px)",
      }}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <span className="p-2 rounded-lg bg-indigo-500/10">
              <svg className="h-5 w-5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </span>
            7-Day AQI Forecast
            {effectiveCity && (
              <span className="text-base font-normal text-muted-foreground">
                — {effectiveCity}
              </span>
            )}
          </h2>
          <p className="text-sm text-muted-foreground ml-9 mt-0.5">
            ML-powered prediction based on OWM forecast data
          </p>
        </div>

        {/* Tab Switcher */}
        <div
          className="flex rounded-xl overflow-hidden p-1"
          style={{ background: "rgba(255,255,255,0.06)" }}
        >
          {(["forecast", "compare"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                activeTab === tab
                  ? "bg-indigo-500/80 text-white shadow-lg shadow-indigo-500/20"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab === "forecast" ? "📈 Forecast" : "⚖️ Compare"}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20 gap-3">
          <svg className="animate-spin h-6 w-6 text-indigo-400" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <span className="text-muted-foreground">Loading weekly data for {effectiveCity}...</span>
        </div>
      ) : error ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-muted-foreground text-sm">{error}</p>
        </div>
      ) : data ? (
        <>
          {/* Summary Cards */}
          <SummaryCards past={data.past_7_days} next={data.next_7_days} />

          {/* Charts */}
          {activeTab === "forecast" ? (
            <div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-semibold text-foreground">Next 7 Days Prediction</p>
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
                  OWM Forecast + ML Extrapolation
                </span>
              </div>
              <ForecastChart data={data.next_7_days} />
              <AQILegendStrip />
            </div>
          ) : (
            <div>
              <div className="mb-3">
                <p className="text-sm font-semibold text-foreground mb-1">
                  Historical vs Forecast Comparison
                </p>
                <div className="flex items-center gap-5 text-xs">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <div className="w-6 h-0.5 bg-emerald-400 rounded" />
                    Past 7 Days
                  </div>
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <div className="w-6 h-0.5 rounded" style={{ background: "#818cf8", borderTop: "2px dashed #818cf8" }} />
                    Next 7 Days (Predicted)
                  </div>
                </div>
              </div>
              <ComparisonChart past={data.past_7_days} next={data.next_7_days} />
              <AQILegendStrip />

              {/* Day-by-day table */}
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-xs border-separate" style={{ borderSpacing: "0 4px" }}>
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="text-left py-2 px-3">Day</th>
                      <th className="text-center py-2 px-3">Past AQI</th>
                      <th className="text-center py-2 px-3">Past Status</th>
                      <th className="text-center py-2 px-3">Forecast AQI</th>
                      <th className="text-center py-2 px-3">Forecast Status</th>
                      <th className="text-center py-2 px-3">Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.past_7_days.map((p, i) => {
                      const f = data.next_7_days[i];
                      const delta = f ? f.aqi - p.aqi : null;
                      return (
                        <tr
                          key={i}
                          className="hover:bg-white/5 transition-colors rounded-lg"
                        >
                          <td className="py-2 px-3 text-muted-foreground">Day {i + 1}</td>
                          <td className="py-2 px-3 text-center font-bold" style={{ color: getAQIColor(p.aqi) }}>
                            {p.aqi}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span
                              className="px-2 py-0.5 rounded-full text-xs"
                              style={{ background: `${getAQIColor(p.aqi)}20`, color: getAQIColor(p.aqi) }}
                            >
                              {p.bucket}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center font-bold" style={{ color: f ? getAQIColor(f.aqi) : "#94a3b8" }}>
                            {f?.aqi ?? "—"}
                          </td>
                          <td className="py-2 px-3 text-center">
                            {f && (
                              <span
                                className="px-2 py-0.5 rounded-full text-xs"
                                style={{ background: `${getAQIColor(f.aqi)}20`, color: getAQIColor(f.aqi) }}
                              >
                                {f.bucket}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center">
                            {delta !== null && (
                              <span
                                className="font-semibold"
                                style={{ color: delta > 0 ? "#ef4444" : delta < 0 ? "#10b981" : "#94a3b8" }}
                              >
                                {delta > 0 ? `↑ +${delta}` : delta < 0 ? `↓ ${delta}` : "→ 0"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
