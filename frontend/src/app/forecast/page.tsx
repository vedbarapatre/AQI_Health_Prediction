"use client";

import { useState, useEffect } from "react";
import { Card, StatCard } from "@/components/ui/Card";
import { ForecastChart, ChartSkeleton } from "@/components/charts/Charts";
import { mlApi } from "@/lib/api";

const cities = ["Delhi", "Mumbai", "Bangalore", "Chennai", "Kolkata", "Hyderabad", "Pune", "Jaipur", "Ahmedabad", "Lucknow"];

interface ModelMetrics {
    test_r2: number;
    test_rmse: number;
    test_mae: number;
    accuracy_grade: string;
    model_type: string;
}

export default function ForecastPage() {
    const [selectedCity, setSelectedCity] = useState("Delhi");
    const [forecastHours, setForecastHours] = useState(24);
    const [loading, setLoading] = useState(true);
    const [forecastData, setForecastData] = useState<any[]>([]);
    const [modelUsed, setModelUsed] = useState<string>("Not Trained");
    const [modelAccuracy, setModelAccuracy] = useState<string>("Unknown");
    const [currentAqi, setCurrentAqi] = useState<number>(0);

    // UI States
    const [collectStatus, setCollectStatus] = useState<string | null>(null);
    const [trainingStatus, setTrainingStatus] = useState<string | null>(null);
    const [dataStats, setDataStats] = useState<any>(null);
    const [modelMetrics, setModelMetrics] = useState<ModelMetrics | null>(null);
    const [showMetrics, setShowMetrics] = useState(false);

    // Fetch model status on load
    useEffect(() => {
        fetchModelStatus();
    }, []);

    // Fetch forecast when city or hours change
    useEffect(() => {
        fetchForecast();
    }, [selectedCity, forecastHours]);

    const fetchModelStatus = async () => {
        try {
            const response = await mlApi.getModelStatus();
            const data = response.data as any;

            if (data.accuracy) {
                setModelMetrics({
                    test_r2: data.accuracy.test_r2,
                    test_rmse: data.accuracy.test_rmse,
                    test_mae: data.accuracy.test_mae,
                    accuracy_grade: data.accuracy.accuracy_grade,
                    model_type: data.accuracy.model_type
                });
                setModelAccuracy(data.accuracy.accuracy_grade);
            }

            setDataStats({
                total: data.data_available,
                ready: data.ready_for_training
            });
        } catch (error) {
            console.error("Error fetching model status:", error);
        }
    };

    const fetchForecast = async () => {
        setLoading(true);
        try {
            const response = await mlApi.getForecast(selectedCity, forecastHours);
            const data = response.data as any;

            if (data.forecast) {
                setForecastData(data.forecast);
                setModelUsed(data.model_used || "Unknown");
                setModelAccuracy(data.model_accuracy || "Unknown");
                setCurrentAqi(data.current_aqi || 0);
            }
        } catch (error) {
            console.error("Error fetching forecast:", error);
            setForecastData([]);
            setModelUsed("Error");
        } finally {
            setLoading(false);
        }
    };

    const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

    const handleCollectData = async () => {
        setCollectStatus("Collecting data from 10 cities...");
        try {
            // Collect multiple iterations for more data
            const response = await fetch(`${API_BASE_URL}/api/ml/collect-data?iterations=5`, {
                method: "POST"
            });
            const data = await response.json();

            setCollectStatus(`✓ Collected ${data.collected} records (Total: ${data.total_records})`);
            setDataStats({ total: data.total_records, ready: data.ready_for_training });

            setTimeout(() => setCollectStatus(null), 5000);
        } catch (error) {
            console.error("Collection error:", error);
            setCollectStatus("✗ Collection Failed");
            setTimeout(() => setCollectStatus(null), 3000);
        }
    };

    const handleTrainModel = async (modelType: string) => {
        setTrainingStatus(`Training ${modelType}...`);
        try {
            const response = await fetch(`${API_BASE_URL}/api/ml/train?model_type=${modelType}`, {
                method: "POST"
            });
            const data = await response.json();

            if (data.status === "success") {
                setTrainingStatus(`✓ ${data.message}`);
                setModelMetrics({
                    test_r2: data.metrics.test_r2,
                    test_rmse: data.metrics.test_rmse,
                    test_mae: data.metrics.test_mae,
                    accuracy_grade: data.metrics.accuracy_grade,
                    model_type: data.metrics.model_type
                });
                setModelAccuracy(data.metrics.accuracy_grade);

                // Refresh forecast with new model
                setTimeout(() => {
                    fetchForecast();
                    setTrainingStatus(null);
                }, 2000);
            } else {
                setTrainingStatus(`⚠ ${data.message}`);
                setTimeout(() => setTrainingStatus(null), 5000);
            }
        } catch (error) {
            console.error("Training error:", error);
            setTrainingStatus("✗ Training Failed");
            setTimeout(() => setTrainingStatus(null), 3000);
        }
    };

    const handleCompareModels = async () => {
        setTrainingStatus("Comparing all models (this may take a minute)...");
        try {
            const response = await fetch(`${API_BASE_URL}/api/ml/compare-models`, {
                method: "POST"
            });
            const data = await response.json();

            if (data.status === "success") {
                setTrainingStatus(`✓ Best model: ${data.best_model} (R² = ${data.best_r2.toFixed(4)})`);
                fetchModelStatus();
                fetchForecast();
            }
            setTimeout(() => setTrainingStatus(null), 5000);
        } catch (error) {
            console.error("Comparison error:", error);
            setTrainingStatus("✗ Comparison Failed");
            setTimeout(() => setTrainingStatus(null), 3000);
        }
    };

    // Calculate stats
    const avgForecast = forecastData.length > 0
        ? Math.floor(forecastData.reduce((acc, d) => acc + d.predicted_aqi, 0) / forecastData.length)
        : 0;

    const maxForecast = forecastData.length > 0
        ? Math.max(...forecastData.map((d) => d.predicted_aqi))
        : 0;

    const avgConfidence = forecastData.length > 0
        ? Math.round((forecastData.reduce((acc, d) => acc + d.confidence, 0) / forecastData.length) * 100)
        : 0;

    // Get accuracy color
    const getAccuracyColor = (grade: string) => {
        switch (grade) {
            case 'Excellent': return 'text-emerald-500';
            case 'Good': return 'text-green-500';
            case 'Fair': return 'text-yellow-500';
            default: return 'text-orange-500';
        }
    };

    return (
        <div className="container mx-auto px-4 py-8">
            {/* Header */}
            <div className="mb-8">
                <h1 className="text-4xl font-bold mb-2">
                    <span className="bg-gradient-to-r from-primary to-purple-500 bg-clip-text text-transparent">
                        AQI Forecast
                    </span>
                </h1>
                <p className="text-muted-foreground text-lg">
                    AI-powered predictions using Machine Learning
                </p>
            </div>

            {/* Model Training Panel */}
            <Card className="mb-6 bg-gradient-to-r from-blue-500/5 to-purple-500/5 border-primary/20">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Data Stats */}
                    <div className="flex items-center gap-4">
                        <div className="px-4 py-2 rounded-lg bg-card border border-border">
                            <p className="text-xs text-muted-foreground">Training Data</p>
                            <p className="text-xl font-bold">{dataStats?.total || 0} records</p>
                        </div>
                        <div className="px-4 py-2 rounded-lg bg-card border border-border">
                            <p className="text-xs text-muted-foreground">Model Accuracy</p>
                            <p className={`text-xl font-bold ${getAccuracyColor(modelAccuracy)}`}>
                                {modelAccuracy}
                            </p>
                        </div>
                        {modelMetrics && (
                            <div className="px-4 py-2 rounded-lg bg-card border border-border">
                                <p className="text-xs text-muted-foreground">R² Score</p>
                                <p className="text-xl font-bold">{(modelMetrics.test_r2 * 100).toFixed(1)}%</p>
                            </div>
                        )}
                    </div>

                    {/* Training Buttons */}
                    <div className="flex flex-wrap gap-2">
                        <button
                            onClick={handleCollectData}
                            disabled={!!collectStatus}
                            className="px-4 py-2 text-sm font-medium rounded-xl bg-blue-500/10 text-blue-500 hover:bg-blue-500/20 transition-colors disabled:opacity-50 flex items-center gap-2"
                        >
                            {collectStatus ? (
                                <>
                                    <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                    </svg>
                                    {collectStatus}
                                </>
                            ) : (
                                <>📥 Collect Data</>
                            )}
                        </button>

                        <button
                            onClick={() => handleTrainModel("gradient_boosting")}
                            disabled={!!trainingStatus || (dataStats?.total || 0) < 100}
                            className="px-4 py-2 text-sm font-medium rounded-xl bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 transition-colors disabled:opacity-50"
                        >
                            🚀 Train Gradient Boosting
                        </button>

                        <button
                            onClick={() => handleTrainModel("random_forest")}
                            disabled={!!trainingStatus || (dataStats?.total || 0) < 100}
                            className="px-4 py-2 text-sm font-medium rounded-xl bg-primary/10 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
                        >
                            🌲 Train Random Forest
                        </button>

                        <button
                            onClick={handleCompareModels}
                            disabled={!!trainingStatus || (dataStats?.total || 0) < 100}
                            className="px-4 py-2 text-sm font-medium rounded-xl bg-purple-500/10 text-purple-500 hover:bg-purple-500/20 transition-colors disabled:opacity-50"
                        >
                            ⚡ Compare All Models
                        </button>
                    </div>
                </div>

                {/* Status Messages */}
                {(collectStatus || trainingStatus) && (
                    <div className="mt-4 p-3 rounded-lg bg-card border border-border">
                        <p className="text-sm font-medium">
                            {collectStatus || trainingStatus}
                        </p>
                    </div>
                )}

                {/* Model Metrics */}
                {modelMetrics && (
                    <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="p-3 rounded-lg bg-card border border-border">
                            <p className="text-xs text-muted-foreground">Model Type</p>
                            <p className="font-semibold">{modelMetrics.model_type}</p>
                        </div>
                        <div className="p-3 rounded-lg bg-card border border-border">
                            <p className="text-xs text-muted-foreground">RMSE (lower is better)</p>
                            <p className="font-semibold">{modelMetrics.test_rmse}</p>
                        </div>
                        <div className="p-3 rounded-lg bg-card border border-border">
                            <p className="text-xs text-muted-foreground">MAE (avg error)</p>
                            <p className="font-semibold">{modelMetrics.test_mae}</p>
                        </div>
                        <div className="p-3 rounded-lg bg-card border border-border">
                            <p className="text-xs text-muted-foreground">R² Score</p>
                            <p className="font-semibold">{(modelMetrics.test_r2 * 100).toFixed(2)}%</p>
                        </div>
                    </div>
                )}
            </Card>

            {/* Forecast Controls */}
            <Card className="mb-6">
                <div className="flex flex-wrap items-end gap-4">
                    <div>
                        <label className="block text-sm font-medium mb-2">Select City</label>
                        <select
                            value={selectedCity}
                            onChange={(e) => setSelectedCity(e.target.value)}
                            className="px-4 py-2 rounded-lg bg-muted border border-border focus:outline-none focus:ring-2 focus:ring-primary min-w-[150px]"
                        >
                            {cities.map((city) => (
                                <option key={city} value={city}>
                                    {city}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-2">Forecast Period</label>
                        <div className="flex gap-2">
                            {[24, 48, 72, 168].map((hours) => (
                                <button
                                    key={hours}
                                    onClick={() => setForecastHours(hours)}
                                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${forecastHours === hours
                                        ? "bg-primary text-primary-foreground"
                                        : "bg-muted hover:bg-muted/80"
                                        }`}
                                >
                                    {hours === 168 ? "7 days" : `${hours}h`}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center gap-2 ml-auto">
                        <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border ${modelUsed.includes("Fallback") || modelUsed === "Not Trained"
                            ? "bg-yellow-500/10 border-yellow-500/20"
                            : "bg-emerald-500/10 border-emerald-500/20"
                            }`}>
                            <div className={`w-2 h-2 rounded-full ${modelUsed.includes("Fallback") || modelUsed === "Not Trained"
                                ? "bg-yellow-500"
                                : "bg-emerald-500"
                                } animate-pulse`} />
                            <span className={`text-sm font-medium ${modelUsed.includes("Fallback") || modelUsed === "Not Trained"
                                ? "text-yellow-500"
                                : "text-emerald-500"
                                }`}>
                                {modelUsed}
                            </span>
                        </div>
                    </div>
                </div>
            </Card>

            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                <StatCard
                    title="Current AQI"
                    value={Math.round(currentAqi)}
                    subtitle={selectedCity}
                    color={currentAqi > 200 ? "danger" : currentAqi > 100 ? "warning" : "success"}
                    icon={
                        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                        </svg>
                    }
                />

                <StatCard
                    title="Average Predicted"
                    value={avgForecast}
                    subtitle={`Next ${forecastHours}h`}
                    color={avgForecast > 200 ? "danger" : avgForecast > 100 ? "warning" : "success"}
                    icon={
                        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                        </svg>
                    }
                />

                <StatCard
                    title="Peak Prediction"
                    value={maxForecast}
                    subtitle="Maximum expected"
                    color="danger"
                    icon={
                        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                        </svg>
                    }
                />

                <StatCard
                    title="Model Confidence"
                    value={`${avgConfidence}%`}
                    subtitle={modelAccuracy}
                    color="default"
                    icon={
                        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                        </svg>
                    }
                />
            </div>

            {/* Forecast Chart */}
            <Card className="mb-6">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-semibold">
                        AQI Forecast for {selectedCity}
                    </h2>
                    <span className="text-sm text-muted-foreground">
                        Generated at {typeof window !== 'undefined' ? new Date().toLocaleTimeString() : ''}
                    </span>
                </div>
                {loading ? (
                    <ChartSkeleton height={400} />
                ) : (
                    <ForecastChart data={forecastData} height={400} />
                )}
            </Card>

            {/* Detailed Forecast Table */}
            <Card>
                <h2 className="text-xl font-semibold mb-4">Detailed Forecast</h2>
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="border-b border-border">
                                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Time</th>
                                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Predicted AQI</th>
                                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Category</th>
                                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Confidence</th>
                                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Range</th>
                            </tr>
                        </thead>
                        <tbody>
                            {forecastData.slice(0, 12).map((item, index) => {
                                const aqi = item.predicted_aqi;
                                const bucket = item.aqi_bucket || "Unknown";

                                return (
                                    <tr key={index} className="border-b border-border/50 hover:bg-muted/50">
                                        <td className="py-3 px-4">
                                            {new Date(item.timestamp).toLocaleString("en-US", {
                                                month: "short",
                                                day: "numeric",
                                                hour: "2-digit",
                                                minute: "2-digit",
                                            })}
                                        </td>
                                        <td className="py-3 px-4 font-semibold">{Math.round(aqi)}</td>
                                        <td className="py-3 px-4">
                                            <span
                                                className={`px-2 py-1 rounded text-xs font-medium ${aqi <= 50 ? "aqi-good" :
                                                    aqi <= 100 ? "aqi-satisfactory" :
                                                        aqi <= 200 ? "aqi-moderate" :
                                                            aqi <= 300 ? "aqi-poor" :
                                                                aqi <= 400 ? "aqi-very-poor" : "aqi-severe"
                                                    }`}
                                            >
                                                {bucket}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4">
                                            <div className="flex items-center gap-2">
                                                <div className="w-16 h-2 rounded-full bg-muted overflow-hidden">
                                                    <div
                                                        className="h-full rounded-full bg-primary"
                                                        style={{ width: `${item.confidence * 100}%` }}
                                                    />
                                                </div>
                                                <span className="text-sm text-muted-foreground">
                                                    {Math.round(item.confidence * 100)}%
                                                </span>
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 text-sm text-muted-foreground">
                                            {item.confidence_interval ? (
                                                `${Math.round(item.confidence_interval.low)} - ${Math.round(item.confidence_interval.high)}`
                                            ) : '-'}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </Card>
        </div>
    );
}
