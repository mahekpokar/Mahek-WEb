import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-ml-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-ml-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "XAU/USD Multi-Timeframe Regime Terminal — mahekpokar.com/ml-live",
  description:
    "Live 1m XAU/USD candlestick terminal with calibrated 30m/60m 5-class CatBoost-ONNX regime probabilities.",
};

export default function MlLiveLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${inter.variable} ${jetbrainsMono.variable} min-h-screen bg-[#0B0E14] text-[#E6EDF3] antialiased selection:bg-[#0B2536] selection:text-[#7DD3FC]`}
      style={{ fontFamily: "var(--font-ml-inter), sans-serif" }}
    >
      {children}
    </div>
  );
}
