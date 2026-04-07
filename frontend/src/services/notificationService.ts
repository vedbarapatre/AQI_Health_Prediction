const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export class NotificationService {
    private static hasPermission = false;

    // ── Browser Push Notifications ───────────────────────────────────────────

    static async requestPermission(): Promise<boolean> {
        if (typeof window === "undefined" || !("Notification" in window)) {
            console.warn("This browser does not support notifications");
            return false;
        }

        if (Notification.permission === "granted") {
            this.hasPermission = true;
            return true;
        }

        if (Notification.permission !== "denied") {
            const permission = await Notification.requestPermission();
            this.hasPermission = permission === "granted";
            return this.hasPermission;
        }

        return false;
    }

    static async showHealthAlert(message: string, aqi: number, riskLevel: string) {
        if (!this.hasPermission) {
            await this.requestPermission();
        }

        if (this.hasPermission) {
            const icon = riskLevel === "Severe" ? "🚨" : riskLevel === "High" ? "⚠️" : "ℹ️";

            new Notification(`${icon} AQI Health Alert`, {
                body: `${message}\nCurrent AQI: ${aqi}`,
                icon: "/icon-192x192.png",
                tag: "aqi-health-alert",
                requireInteraction: riskLevel === "Severe",
            });
        }
    }

    // ── Email (SMTP) Notifications ───────────────────────────────────────────

    static async subscribeEmail(
        email: string,
        notifyOn: string[] = ["High", "Severe"]
    ): Promise<{ success: boolean; message: string }> {
        const token = localStorage.getItem("token");
        if (!token) return { success: false, message: "Not logged in." };

        const res = await fetch(`${API_URL}/api/notifications/subscribe`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ email, notify_on: notifyOn }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Subscription failed");
        return data;
    }

    static async unsubscribeEmail(): Promise<{ success: boolean; message: string }> {
        const token = localStorage.getItem("token");
        if (!token) return { success: false, message: "Not logged in." };

        const res = await fetch(`${API_URL}/api/notifications/unsubscribe`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Unsubscription failed");
        return data;
    }

    static async getEmailStatus(): Promise<{
        email_alerts_enabled: boolean;
        email_alerts_to: string | null;
        notify_on: string[];
    } | null> {
        const token = localStorage.getItem("token");
        if (!token) return null;

        const res = await fetch(`${API_URL}/api/notifications/status`, {
            headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) return null;
        return await res.json();
    }

    static async sendTestAlert(email: string): Promise<{ success: boolean; message: string }> {
        const token = localStorage.getItem("token");
        if (!token) return { success: false, message: "Not logged in." };

        const res = await fetch(`${API_URL}/api/notifications/send-test`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ email }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Failed to send test");
        return data;
    }

    static async checkAndAlert(): Promise<{ success: boolean; message: string }> {
        const token = localStorage.getItem("token");
        if (!token) return { success: false, message: "Not logged in." };

        const res = await fetch(`${API_URL}/api/notifications/check-and-alert`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Failed to check risk");
        return data;
    }
}
