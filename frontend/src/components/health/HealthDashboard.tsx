"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { NotificationService } from "@/services/notificationService";

interface DiseasePollutantDetail {
    pollutant: string;
    value: number;
    threshold: number;
    unit: string;
    diseases: string[];
    description: string;
}

interface HealthRiskData {
    user: string;
    location: string;
    aqi: number;
    aqi_source: string;
    risk_level: string;
    risk_score: number;
    recommendations: string[];
    alert_message: string | null;
    should_notify: boolean;
    predicted_diseases?: string[];
    triggered_pollutants?: DiseasePollutantDetail[];
    has_harmful_pollutants?: boolean;
    health_profile: {
        age: number | null;
        conditions: string[];
        is_smoker: boolean;
    };
}

interface EmailAlertStatus {
    email_alerts_enabled: boolean;
    email_alerts_to: string | null;
    notify_on: string[];
}

export default function HealthDashboard() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [healthData, setHealthData] = useState<HealthRiskData | null>(null);
    const [isAuthenticated, setIsAuthenticated] = useState(false);

    // Email alert state
    const [emailStatus, setEmailStatus] = useState<EmailAlertStatus | null>(null);
    const [showEmailModal, setShowEmailModal] = useState(false);
    const [emailInput, setEmailInput] = useState("");
    const [notifyOn, setNotifyOn] = useState<string[]>(["High", "Severe"]);
    const [emailLoading, setEmailLoading] = useState(false);
    const [emailMessage, setEmailMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
    const [testSending, setTestSending] = useState(false);
    const [checkAlertLoading, setCheckAlertLoading] = useState(false);
    const [checkAlertMsg, setCheckAlertMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

    useEffect(() => {
        const token = localStorage.getItem("token");
        setIsAuthenticated(!!token);

        if (!token) {
            setLoading(false);
            return;
        }

        fetchHealthRisk();
        fetchEmailStatus();

        const interval = setInterval(fetchHealthRisk, 15 * 60 * 1000);
        return () => clearInterval(interval);
    }, []);

    const fetchHealthRisk = async () => {
        try {
            const token = localStorage.getItem("token");
            if (!token) return;

            const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
            const response = await fetch(`${API_URL}/api/health/my-risk`, {
                headers: { Authorization: `Bearer ${token}` },
            });

            if (!response.ok) {
                if (response.status === 401) {
                    localStorage.removeItem("token");
                    localStorage.removeItem("user");
                    setIsAuthenticated(false);
                    return;
                }
                throw new Error("Failed to fetch health data");
            }

            const data: HealthRiskData = await response.json();
            setHealthData(data);

            if (data.should_notify && data.alert_message) {
                NotificationService.showHealthAlert(data.alert_message, data.aqi, data.risk_level);
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const fetchEmailStatus = async () => {
        const status = await NotificationService.getEmailStatus();
        if (status) {
            setEmailStatus(status);
            if (status.email_alerts_to) setEmailInput(status.email_alerts_to);
            if (status.notify_on?.length) setNotifyOn(status.notify_on);
        }
    };

    const handleSubscribe = async () => {
        if (!emailInput.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput)) {
            setEmailMessage({ type: "error", text: "Please enter a valid email address." });
            return;
        }
        setEmailLoading(true);
        setEmailMessage(null);
        try {
            const result = await NotificationService.subscribeEmail(emailInput.trim(), notifyOn);
            setEmailMessage({ type: "success", text: result.message });
            await fetchEmailStatus();
            setTimeout(() => setShowEmailModal(false), 2000);
        } catch (e: any) {
            setEmailMessage({ type: "error", text: e.message || "Subscription failed." });
        } finally {
            setEmailLoading(false);
        }
    };

    const handleUnsubscribe = async () => {
        setEmailLoading(true);
        setEmailMessage(null);
        try {
            const result = await NotificationService.unsubscribeEmail();
            setEmailMessage({ type: "success", text: result.message });
            await fetchEmailStatus();
        } catch (e: any) {
            setEmailMessage({ type: "error", text: e.message || "Failed to unsubscribe." });
        } finally {
            setEmailLoading(false);
        }
    };

    const handleSendTest = async () => {
        if (!emailInput.trim()) return;
        setTestSending(true);
        setEmailMessage(null);
        try {
            const result = await NotificationService.sendTestAlert(emailInput.trim());
            setEmailMessage({ type: "success", text: result.message });
        } catch (e: any) {
            setEmailMessage({ type: "error", text: e.message || "Failed to send test." });
        } finally {
            setTestSending(false);
        }
    };

    const handleCheckAndAlert = async () => {
        setCheckAlertLoading(true);
        setCheckAlertMsg(null);
        try {
            const result = await NotificationService.checkAndAlert();
            setCheckAlertMsg({ type: "success", text: result.message });
            // Refresh health data after check
            await fetchHealthRisk();
        } catch (e: any) {
            setCheckAlertMsg({ type: "error", text: e.message || "Failed to check risk." });
        } finally {
            setCheckAlertLoading(false);
        }
    };

    const toggleNotifyLevel = (level: string) => {
        setNotifyOn((prev) =>
            prev.includes(level) ? prev.filter((l) => l !== level) : [...prev, level]
        );
    };

    const getRiskColor = (level: string) => {
        switch (level) {
            case "Low": return "text-green-500 bg-green-500/10 border-green-500/30";
            case "Moderate": return "text-yellow-500 bg-yellow-500/10 border-yellow-500/30";
            case "High": return "text-orange-500 bg-orange-500/10 border-orange-500/30";
            case "Severe": return "text-red-500 bg-red-500/10 border-red-500/30";
            default: return "text-muted-foreground bg-muted border-border";
        }
    };

    const getRiskIcon = (level: string) => {
        switch (level) {
            case "Low": return "✅";
            case "Moderate": return "⚠️";
            case "High": return "🔶";
            case "Severe": return "🚨";
            default: return "ℹ️";
        }
    };

    // ── Not logged in ───────────────────────────────────────────────────────
    if (!isAuthenticated) {
        return (
            <div className="bg-card border border-border/50 rounded-2xl p-6 shadow-lg">
                <div className="text-center py-8">
                    <div className="text-4xl mb-4">🏥</div>
                    <h3 className="text-xl font-bold mb-2">Personalized Health Alerts</h3>
                    <p className="text-muted-foreground mb-4">
                        Log in to receive personalized AQI health alerts based on your health profile.
                    </p>
                    <div className="flex gap-3 justify-center">
                        <Link href="/login">
                            <button className="px-6 py-2 rounded-lg bg-primary text-primary-foreground font-medium hover:opacity-90 transition-opacity">
                                Login
                            </button>
                        </Link>
                        <Link href="/register">
                            <button className="px-6 py-2 rounded-lg border border-primary text-primary font-medium hover:bg-primary/10 transition-colors">
                                Register
                            </button>
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="bg-card border border-border/50 rounded-2xl p-6 shadow-lg">
                <div className="flex items-center justify-center py-8">
                    <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
                    <span className="ml-3 text-muted-foreground">Analyzing your health risk...</span>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="bg-card border border-border/50 rounded-2xl p-6 shadow-lg">
                <div className="text-center py-8 text-red-500">
                    <div className="text-3xl mb-2">⚠️</div>
                    <p>{error}</p>
                    <button
                        onClick={() => { setError(""); fetchHealthRisk(); }}
                        className="mt-4 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm"
                    >
                        Retry
                    </button>
                </div>
            </div>
        );
    }

    if (!healthData) return null;

    // ── Main UI ─────────────────────────────────────────────────────────────
    return (
        <>
            <div className="bg-card border border-border/50 rounded-2xl p-6 shadow-lg">
                {/* Header */}
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        <span>🏥</span>
                        Your Health Risk Assessment
                    </h2>
                    <Link href="/profile" className="text-sm text-primary hover:underline">
                        Edit Profile →
                    </Link>
                </div>

                {/* Risk Level Card */}
                <div className={`p-4 rounded-xl border-2 ${getRiskColor(healthData.risk_level)} mb-4`}>
                    <div className="flex items-center justify-between">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <span className="text-2xl">{getRiskIcon(healthData.risk_level)}</span>
                                <span className="text-2xl font-bold">{healthData.risk_level} Risk</span>
                            </div>
                            <p className="text-sm opacity-80">
                                AQI in {healthData.location}: <strong>{Math.round(healthData.aqi)}</strong>
                            </p>
                        </div>
                        <div className="text-right">
                            <div className="text-3xl font-bold">{healthData.risk_score}</div>
                            <div className="text-xs opacity-70">Risk Score</div>
                        </div>
                    </div>
                </div>

                {/* Alert Message */}
                {healthData.alert_message && (
                    <div
                        className={`p-3 rounded-lg mb-4 ${
                            healthData.risk_level === "Severe"
                                ? "bg-red-500/20 text-red-400 border border-red-500/30"
                                : "bg-orange-500/20 text-orange-400 border border-orange-500/30"
                        }`}
                    >
                        <p className="font-medium">{healthData.alert_message}</p>
                    </div>
                )}

                {/* Recommendations */}
                <div className="space-y-2 mb-6">
                    <h3 className="font-semibold text-sm text-muted-foreground">Recommendations for you:</h3>
                    {healthData.recommendations.map((rec, index) => (
                        <div key={index} className="text-sm p-3 rounded-lg bg-muted/30 border border-border/30 flex items-start gap-3">
                            <span className="text-primary mt-0.5">•</span>
                            {rec}
                        </div>
                    ))}
                </div>

                {/* --- Predicted Diseases Section --- */}
                {healthData.predicted_diseases && healthData.predicted_diseases.length > 0 && (
                    <div className="mb-6 p-4 rounded-xl bg-red-500/5 border border-red-500/20">
                        <h3 className="text-sm font-bold text-red-400 mb-3 flex items-center gap-2">
                            🦠 Predicted Health Risks (Evidence-based)
                        </h3>
                        <div className="flex flex-wrap gap-2">
                            {healthData.predicted_diseases.map((disease) => (
                                <span 
                                    key={disease} 
                                    className="px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-semibold shadow-sm"
                                >
                                    ⚠️ {disease}
                                </span>
                            ))}
                        </div>
                    </div>
                )}

                {/* --- Triggered Pollutants Detail --- */}
                {healthData.triggered_pollutants && healthData.triggered_pollutants.length > 0 && (
                    <div className="mb-6 space-y-3">
                        <h3 className="text-sm font-semibold text-muted-foreground">Detailed Pollutant Analysis:</h3>
                        <div className="grid gap-3">
                            {healthData.triggered_pollutants.map((pollutant, idx) => (
                                <div key={idx} className="p-3 rounded-xl bg-orange-500/10 border border-orange-500/20">
                                    <div className="flex justify-between items-start mb-2">
                                        <div className="flex items-center gap-2">
                                            <span className="font-bold text-orange-400">{pollutant.pollutant}</span>
                                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30 uppercase">
                                                Exceeding Limit
                                            </span>
                                        </div>
                                        <div className="text-right">
                                            <span className="text-sm font-bold text-white">{pollutant.value} {pollutant.unit}</span>
                                            <p className="text-[10px] text-muted-foreground">Safe: {pollutant.threshold} {pollutant.unit}</p>
                                        </div>
                                    </div>
                                    <p className="text-xs text-muted-foreground italic mb-2">"{pollutant.description}"</p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {pollutant.diseases.map((d, dIdx) => (
                                            <span key={dIdx} className="text-[10px] font-medium text-red-300/80">
                                                # {d}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Health Profile Summary */}
                <div className="pt-4 border-t border-border">
                    <h3 className="font-semibold text-sm text-muted-foreground mb-2">Your Health Profile:</h3>
                    <div className="flex flex-wrap gap-2">
                        {healthData.health_profile.age && (
                            <span className="px-2 py-1 rounded-full bg-muted text-xs">
                                Age: {healthData.health_profile.age}
                            </span>
                        )}
                        {healthData.health_profile.conditions
                            .filter((c) => c !== "None")
                            .map((condition) => (
                                <span
                                    key={condition}
                                    className="px-2 py-1 rounded-full bg-primary/20 text-primary text-xs"
                                >
                                    {condition}
                                </span>
                            ))}
                        {healthData.health_profile.is_smoker && (
                            <span className="px-2 py-1 rounded-full bg-orange-500/20 text-orange-500 text-xs">
                                🚬 Smoker
                            </span>
                        )}
                    </div>
                </div>

                {/* ── Check Risk & Send Alert Button ── */}
                {emailStatus?.email_alerts_enabled && (
                    <div className="pt-4">
                        <button
                            id="check-risk-alert-btn"
                            onClick={handleCheckAndAlert}
                            disabled={checkAlertLoading}
                            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold text-sm bg-gradient-to-r from-violet-600 to-indigo-600 text-white hover:shadow-lg hover:shadow-violet-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {checkAlertLoading ? (
                                <>
                                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    Checking live risk...
                                </>
                            ) : (
                                <>
                                    <span>📡</span>
                                    Check My Risk &amp; Send Alert
                                </>
                            )}
                        </button>
                        {checkAlertMsg && (
                            <div
                                className={`mt-2 p-3 rounded-xl text-xs font-medium flex items-start gap-2 ${
                                    checkAlertMsg.type === "success"
                                        ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-400"
                                        : "bg-red-500/10 border border-red-500/30 text-red-400"
                                }`}
                            >
                                {checkAlertMsg.text}
                            </div>
                        )}
                    </div>
                )}

                {/* ── Email Alert Subscription Banner ── */}
                <div className="mt-5 pt-4 border-t border-border">
                    {emailStatus?.email_alerts_enabled ? (
                        /* Subscribed state */
                        <div className="flex items-center justify-between p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-emerald-500/20 flex items-center justify-center text-lg">
                                    ✅
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-emerald-400">Email Alerts Active</p>
                                    <p className="text-xs text-muted-foreground truncate max-w-[220px]">
                                        {emailStatus.email_alerts_to}
                                    </p>
                                </div>
                            </div>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => setShowEmailModal(true)}
                                    className="text-xs px-3 py-1.5 rounded-lg bg-muted/50 hover:bg-muted border border-border transition-colors"
                                >
                                    Edit
                                </button>
                                <button
                                    onClick={handleUnsubscribe}
                                    disabled={emailLoading}
                                    className="text-xs px-3 py-1.5 rounded-lg text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition-colors disabled:opacity-50"
                                >
                                    {emailLoading ? "..." : "Unsubscribe"}
                                </button>
                            </div>
                        </div>
                    ) : (
                        /* Not subscribed state */
                        <div className="flex items-center justify-between p-4 rounded-xl bg-blue-500/10 border border-blue-500/30">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-blue-500/20 flex items-center justify-center text-lg">
                                    🔔
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-blue-300">Enable Email Alerts</p>
                                    <p className="text-xs text-muted-foreground">Get health alerts sent to your inbox</p>
                                </div>
                            </div>
                            <button
                                id="enable-email-alerts-btn"
                                onClick={() => setShowEmailModal(true)}
                                className="text-sm font-semibold px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:shadow-lg hover:shadow-blue-500/30 transition-all"
                            >
                                Enable Now
                            </button>
                        </div>
                    )}

                    {/* Unsubscribe feedback */}
                    {emailMessage && !showEmailModal && (
                        <p
                            className={`mt-2 text-xs text-center ${
                                emailMessage.type === "success" ? "text-emerald-400" : "text-red-400"
                            }`}
                        >
                            {emailMessage.text}
                        </p>
                    )}
                </div>
            </div>

            {/* ── Email Subscription Modal ── */}
            {showEmailModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    {/* Backdrop */}
                    <div
                        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
                        onClick={() => { setShowEmailModal(false); setEmailMessage(null); }}
                    />

                    {/* Modal */}
                    <div className="relative z-10 w-full max-w-md bg-card border border-border/80 rounded-2xl shadow-2xl overflow-hidden">
                        {/* Modal Header */}
                        <div className="bg-gradient-to-r from-blue-600/20 to-indigo-600/20 border-b border-border px-6 py-5">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-xl shadow-lg">
                                        📧
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-lg">Email Health Alerts</h3>
                                        <p className="text-xs text-muted-foreground">Powered by Gmail SMTP</p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => { setShowEmailModal(false); setEmailMessage(null); }}
                                    className="w-8 h-8 rounded-lg bg-muted/50 hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                                >
                                    ✕
                                </button>
                            </div>
                        </div>

                        {/* Modal Body */}
                        <div className="p-6 space-y-5">
                            {/* Email Input */}
                            <div>
                                <label className="block text-sm font-medium mb-2">
                                    Your Email Address
                                </label>
                                <input
                                    id="alert-email-input"
                                    type="email"
                                    value={emailInput}
                                    onChange={(e) => setEmailInput(e.target.value)}
                                    placeholder="you@example.com"
                                    className="w-full px-4 py-3 rounded-xl bg-muted/50 border border-border focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm transition-all"
                                />
                            </div>

                            {/* Notify On */}
                            <div>
                                <label className="block text-sm font-medium mb-3">
                                    Alert me when risk is:
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    {[
                                        { level: "Moderate", color: "yellow", icon: "⚠️" },
                                        { level: "High", color: "orange", icon: "🔶" },
                                        { level: "Severe", color: "red", icon: "🚨" },
                                        { level: "Low", color: "green", icon: "✅" },
                                    ].map(({ level, color, icon }) => {
                                        const selected = notifyOn.includes(level);
                                        return (
                                            <button
                                                key={level}
                                                onClick={() => toggleNotifyLevel(level)}
                                                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                                                    selected
                                                        ? `bg-${color}-500/20 border-${color}-500/50 text-${color}-400`
                                                        : "bg-muted/30 border-border text-muted-foreground hover:border-border/80"
                                                }`}
                                            >
                                                <span>{icon}</span>
                                                {level}
                                                {selected && <span className="ml-auto text-xs">✓</span>}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Feedback Message */}
                            {emailMessage && (
                                <div
                                    className={`p-3 rounded-xl text-sm font-medium flex items-center gap-2 ${
                                        emailMessage.type === "success"
                                            ? "bg-emerald-500/15 border border-emerald-500/30 text-emerald-400"
                                            : "bg-red-500/15 border border-red-500/30 text-red-400"
                                    }`}
                                >
                                    <span>{emailMessage.type === "success" ? "✅" : "❌"}</span>
                                    {emailMessage.text}
                                </div>
                            )}

                            {/* Action Buttons */}
                            <div className="flex gap-3 pt-1">
                                <button
                                    id="subscribe-alerts-btn"
                                    onClick={handleSubscribe}
                                    disabled={emailLoading}
                                    className="flex-1 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold hover:shadow-lg hover:shadow-blue-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {emailLoading ? (
                                        <span className="flex items-center justify-center gap-2">
                                            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            Subscribing...
                                        </span>
                                    ) : (
                                        "Subscribe to Alerts"
                                    )}
                                </button>
                                <button
                                    id="send-test-alert-btn"
                                    onClick={handleSendTest}
                                    disabled={testSending || !emailInput}
                                    title="Send a test alert email"
                                    className="px-4 py-3 rounded-xl border border-border bg-muted/30 hover:bg-muted text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    {testSending ? (
                                        <span className="w-4 h-4 border-2 border-muted-foreground/30 border-t-muted-foreground rounded-full animate-spin inline-block" />
                                    ) : (
                                        "Test 📧"
                                    )}
                                </button>
                            </div>

                            <p className="text-xs text-muted-foreground text-center leading-relaxed">
                                Alerts are sent via our secure Gmail SMTP server.<br />
                                You can unsubscribe any time from your dashboard.
                            </p>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
