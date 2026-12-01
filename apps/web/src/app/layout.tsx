import "maplibre-gl/dist/maplibre-gl.css";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WaveTrace — Forecast Intelligence",
  description:
    "Reconstruct and measure how marine forecasts evolve across successive snapshots.",
  applicationName: "WaveTrace",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
