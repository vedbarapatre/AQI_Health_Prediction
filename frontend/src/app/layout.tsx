import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";
import { ThemeProvider } from "@/components/providers/ThemeProvider";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["300", "400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "AQI Prediction System | AI-Based Air Quality & Health Monitoring",
  description:
    "Real-time air quality monitoring, AI-powered AQI forecasting, and health risk assessment for cities across India.",
  keywords: [
    "AQI",
    "Air Quality",
    "Air Pollution",
    "PM2.5",
    "Health",
    "India",
    "Forecast",
  ],
  authors: [{ name: "AQI System" }],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} antialiased min-h-screen`}>
        <ThemeProvider>
          <div className="flex flex-col min-h-screen">
            <Navbar />
            <main className="flex-1">{children}</main>
            <footer className="border-t border-border py-6 px-4">
              <div className="container mx-auto text-center text-sm text-muted-foreground">
                <p>
                  © {new Date().getFullYear()} AQI Prediction System. Built with AI
                  for better air quality awareness.
                </p>
                <p className="mt-2">
                  <a href="/login" className="hover:text-foreground transition-colors">
                    Admin Portal
                  </a>
                </p>
              </div>
            </footer>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
