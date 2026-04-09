"""
Email Service
Handles SMTP email sending for AQI health alerts using Gmail.
"""
import smtplib
import logging
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import List, Optional
from ..core.config import settings

logger = logging.getLogger(__name__)


class EmailService:
    """Gmail SMTP Email Service"""

    def __init__(self):
        self.smtp_host = settings.SMTP_HOST
        self.smtp_port = settings.SMTP_PORT
        self.smtp_user = settings.SMTP_USER
        self.smtp_password = settings.SMTP_PASSWORD
        self.from_email = settings.SMTP_FROM_EMAIL
        self.from_name = settings.SMTP_FROM_NAME

    def _get_risk_color(self, risk_level: str) -> str:
        colors = {
            "Low": "#22c55e",
            "Moderate": "#f59e0b",
            "High": "#f97316",
            "Severe": "#ef4444",
        }
        return colors.get(risk_level, "#6b7280")

    def _get_aqi_color(self, aqi: float) -> str:
        if aqi <= 50:
            return "#22c55e"
        elif aqi <= 100:
            return "#84cc16"
        elif aqi <= 200:
            return "#f59e0b"
        elif aqi <= 300:
            return "#f97316"
        elif aqi <= 400:
            return "#ef4444"
        return "#7f1d1d"

    def _build_health_alert_html(
        self,
        username: str,
        location: str,
        aqi: float,
        risk_level: str,
        alert_message: str,
        recommendations: List[str],
        predicted_diseases: Optional[List[str]] = None,
        triggered_pollutants: Optional[List[dict]] = None,
    ) -> str:
        risk_color = self._get_risk_color(risk_level)
        aqi_color = self._get_aqi_color(aqi)
        risk_icon = {
            "Low": "✅",
            "Moderate": "⚠️",
            "High": "🔶",
            "Severe": "🚨",
        }.get(risk_level, "ℹ️")

        rec_items = "".join(
            f'<li style="margin-bottom:8px;color:#d1d5db;">{rec}</li>'
            for rec in recommendations
        )

        # ── Build disease section
        disease_html = ""
        if predicted_diseases:
            disease_tags = "".join(
                f'<span style="display:inline-block;background:rgba(239,68,68,0.2);border:1px solid rgba(239,68,68,0.5);'
                f'color:#fca5a5;border-radius:6px;padding:4px 10px;margin:3px;font-size:12px;">'
                f'&#9888; {d}</span>'
                for d in predicted_diseases
            )
            disease_html = f"""
          <!-- Predicted Diseases -->
          <tr>
            <td style="background:#1e293b;padding:4px 32px 20px;border-left:1px solid #1e3a5f;border-right:1px solid #1e3a5f;">
              <div style="background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.25);border-radius:10px;padding:16px;">
                <p style="margin:0 0 10px;color:#f87171;font-size:13px;font-weight:700;">
                  🦠 Predicted Health Risks Based on Current Pollution Levels
                </p>
                <div style="line-height:2;">{disease_tags}</div>
              </div>
            </td>
          </tr>"""

        # ── Build triggered pollutants section
        pollutant_html = ""
        if triggered_pollutants:
            pollutant_rows = "".join(
                f'<tr>'
                f'<td style="color:#94a3b8;font-size:12px;padding:4px 8px;"><b style="color:#f87171;">{p["pollutant"]}</b></td>'
                f'<td style="color:#fbbf24;font-size:12px;padding:4px 8px;">{p["value"]} {p["unit"]} (limit: {p["threshold"]})</td>'
                f'<td style="color:#cbd5e1;font-size:12px;padding:4px 8px;">{" • ".join(p["diseases"][:2])}</td>'
                f'</tr>'
                for p in triggered_pollutants
            )
            pollutant_html = f"""
          <!-- Pollutant Details -->
          <tr>
            <td style="background:#1e293b;padding:4px 32px 16px;border-left:1px solid #1e3a5f;border-right:1px solid #1e3a5f;">
              <p style="margin:0 0 8px;color:#60a5fa;font-size:13px;font-weight:600;">🧪 Pollutants Exceeding Safe Limits</p>
              <table width="100%" style="border-collapse:collapse;">
                <tr style="background:#0f172a;">
                  <th style="color:#64748b;font-size:11px;text-align:left;padding:6px 8px;">Pollutant</th>
                  <th style="color:#64748b;font-size:11px;text-align:left;padding:6px 8px;">Level</th>
                  <th style="color:#64748b;font-size:11px;text-align:left;padding:6px 8px;">Associated Diseases</th>
                </tr>
                {pollutant_rows}
              </table>
            </td>
          </tr>"""

        return f"""
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>AQI Health Alert</title>
</head>
<body style="margin:0;padding:0;background:#0f172a;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0f172a;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#1e293b,#0f172a);border:1px solid #1e3a5f;border-radius:16px 16px 0 0;padding:32px;text-align:center;">
              <div style="font-size:40px;margin-bottom:12px;">🌫️</div>
              <h1 style="margin:0;font-size:26px;font-weight:700;color:#f8fafc;letter-spacing:-0.5px;">
                AQI Health Alert
              </h1>
              <p style="margin:8px 0 0;color:#94a3b8;font-size:14px;">
                AI-Powered Air Quality &amp; Health Monitoring
              </p>
            </td>
          </tr>

          <!-- Greeting -->
          <tr>
            <td style="background:#1e293b;padding:24px 32px 0;border-left:1px solid #1e3a5f;border-right:1px solid #1e3a5f;">
              <p style="margin:0;color:#cbd5e1;font-size:15px;">
                Hello <strong style="color:#f8fafc;">{username}</strong>, here is your personalized air quality health alert for <strong style="color:#60a5fa;">{location}</strong>.
              </p>
            </td>
          </tr>

          <!-- AQI + Risk Level Row -->
          <tr>
            <td style="background:#1e293b;padding:20px 32px;border-left:1px solid #1e3a5f;border-right:1px solid #1e3a5f;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td width="50%" style="padding-right:10px;">
                    <div style="background:#0f172a;border:1px solid #334155;border-radius:12px;padding:20px;text-align:center;">
                      <p style="margin:0 0 4px;color:#94a3b8;font-size:12px;text-transform:uppercase;letter-spacing:1px;">Current AQI</p>
                      <p style="margin:0;font-size:42px;font-weight:800;color:{aqi_color};">{int(aqi)}</p>
                      <p style="margin:4px 0 0;color:#64748b;font-size:12px;">{location}</p>
                    </div>
                  </td>
                  <td width="50%" style="padding-left:10px;">
                    <div style="background:#0f172a;border:2px solid {risk_color};border-radius:12px;padding:20px;text-align:center;">
                      <p style="margin:0 0 4px;color:#94a3b8;font-size:12px;text-transform:uppercase;letter-spacing:1px;">Health Risk</p>
                      <p style="margin:0;font-size:24px;">{risk_icon}</p>
                      <p style="margin:4px 0 0;font-size:20px;font-weight:700;color:{risk_color};">{risk_level}</p>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Alert Message -->
          <tr>
            <td style="background:#1e293b;padding:0 32px 20px;border-left:1px solid #1e3a5f;border-right:1px solid #1e3a5f;">
              <div style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);border-radius:10px;padding:16px;">
                <p style="margin:0;color:#fca5a5;font-size:14px;font-weight:600;">⚠️ {alert_message}</p>
              </div>
            </td>
          </tr>

          <!-- Recommendations -->
          <tr>
            <td style="background:#1e293b;padding:0 32px 24px;border-left:1px solid #1e3a5f;border-right:1px solid #1e3a5f;">
              <h3 style="margin:0 0 12px;color:#f8fafc;font-size:15px;font-weight:600;">&#128161; Recommendations for You</h3>
              <ul style="margin:0;padding-left:20px;">
                {rec_items}
              </ul>
            </td>
          </tr>

          {disease_html}
          {pollutant_html}

          <!-- Footer -->
          <tr>
            <td style="background:#0f172a;border:1px solid #1e3a5f;border-top:none;border-radius:0 0 16px 16px;padding:24px 32px;text-align:center;">
              <p style="margin:0 0 8px;color:#475569;font-size:12px;">
                You're receiving this because you subscribed to AQI health alerts.
              </p>
              <p style="margin:0;color:#334155;font-size:11px;">
                © 2025 AQI Health Prediction System
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""

    def send_health_alert(
        self,
        to_email: str,
        username: str,
        location: str,
        aqi: float,
        risk_level: str,
        alert_message: str,
        recommendations: List[str],
        predicted_diseases: Optional[List[str]] = None,
        triggered_pollutants: Optional[List[dict]] = None,
    ) -> bool:
        """Send a health alert email via Gmail SMTP."""
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = f"🚨 AQI Health Alert — {risk_level} Risk in {location} (AQI: {int(aqi)})"
            msg["From"] = f"{self.from_name} <{self.from_email}>"
            msg["To"] = to_email

            html_body = self._build_health_alert_html(
                username=username,
                location=location,
                aqi=aqi,
                risk_level=risk_level,
                alert_message=alert_message,
                recommendations=recommendations,
                predicted_diseases=predicted_diseases,
                triggered_pollutants=triggered_pollutants,
            )

            plain_body = (
                f"AQI Health Alert for {username}\n\n"
                f"Location: {location}\n"
                f"Current AQI: {int(aqi)}\n"
                f"Risk Level: {risk_level}\n\n"
                f"Alert: {alert_message}\n\n"
                f"Predicted Health Risks: {', '.join(predicted_diseases) if predicted_diseases else 'None'}\n\n"
                f"Recommendations:\n" + "\n".join(f"- {r}" for r in recommendations)
            )

            msg.attach(MIMEText(plain_body, "plain"))
            msg.attach(MIMEText(html_body, "html"))

            with smtplib.SMTP(self.smtp_host, self.smtp_port) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(self.smtp_user, self.smtp_password)
                server.sendmail(self.from_email, to_email, msg.as_string())

            logger.info(f"Health alert email sent to {to_email} for {location} (AQI: {aqi})")
            return True

        except smtplib.SMTPAuthenticationError:
            logger.error("SMTP authentication failed. Check Gmail App Password.")
            return False
        except smtplib.SMTPException as e:
            logger.error(f"SMTP error sending email to {to_email}: {e}")
            return False
        except Exception as e:
            logger.error(f"Unexpected error sending email to {to_email}: {e}")
            return False

    def send_subscription_confirmation(self, to_email: str, username: str) -> bool:
        """Send a welcome/confirmation email when user enables alerts."""
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = "✅ AQI Health Alerts — Subscription Confirmed"
            msg["From"] = f"{self.from_name} <{self.from_email}>"
            msg["To"] = to_email

            html_body = f"""
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#0f172a;font-family:'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0f172a;padding:40px 20px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#1e293b;border:1px solid #1e3a5f;border-radius:16px;overflow:hidden;">
        <tr>
          <td style="background:linear-gradient(135deg,#1d4ed8,#7c3aed);padding:40px;text-align:center;">
            <div style="font-size:48px;margin-bottom:16px;">🔔</div>
            <h1 style="margin:0;font-size:24px;color:#fff;font-weight:700;">You're all set!</h1>
            <p style="margin:8px 0 0;color:rgba(255,255,255,0.8);font-size:14px;">AQI Health Alerts activated</p>
          </td>
        </tr>
        <tr>
          <td style="padding:32px;">
            <p style="color:#cbd5e1;font-size:15px;margin:0 0 16px;">
              Hi <strong style="color:#f8fafc;">{username}</strong> 👋
            </p>
            <p style="color:#94a3b8;font-size:14px;line-height:1.7;margin:0 0 20px;">
              You'll now receive personalized AQI health alerts directly to this email whenever air quality in your area poses a risk to your health.
            </p>
            <div style="background:#0f172a;border:1px solid #334155;border-radius:10px;padding:20px;margin-bottom:20px;">
              <p style="margin:0 0 8px;color:#60a5fa;font-size:13px;font-weight:600;">What to expect:</p>
              <ul style="margin:0;padding-left:20px;">
                <li style="color:#94a3b8;font-size:13px;margin-bottom:6px;">Real-time alerts when AQI exceeds safe thresholds</li>
                <li style="color:#94a3b8;font-size:13px;margin-bottom:6px;">Personalized recommendations based on your health profile</li>
                <li style="color:#94a3b8;font-size:13px;">Severity ratings: Low → Moderate → High → Severe</li>
              </ul>
            </div>
            <p style="color:#475569;font-size:12px;margin:0;text-align:center;">
              © 2025 AQI Health Prediction System
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
"""
            plain_body = (
                f"Hi {username},\n\n"
                "Your AQI Health Alerts subscription is confirmed!\n\n"
                "You'll receive email alerts when air quality in your area is harmful.\n\n"
                "Stay safe,\nAQI Health Team"
            )

            msg.attach(MIMEText(plain_body, "plain"))
            msg.attach(MIMEText(html_body, "html"))

            with smtplib.SMTP(self.smtp_host, self.smtp_port) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(self.smtp_user, self.smtp_password)
                server.sendmail(self.from_email, to_email, msg.as_string())

            logger.info(f"Subscription confirmation email sent to {to_email}")
            return True

        except Exception as e:
            logger.error(f"Error sending confirmation email to {to_email}: {e}")
            return False


# Singleton instance
email_service = EmailService()
