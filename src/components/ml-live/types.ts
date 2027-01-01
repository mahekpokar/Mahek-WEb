export type RegimeClassId = 0 | 1 | 2 | 3 | 4;
export type HorizonFilter = "30m" | "60m" | "both";

export interface CandleBar {
  /** Unix timestamp in seconds (UTC) */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  /** Dominant 30m regime class on that closed bar */
  regimeClass: RegimeClassId;
  confidence?: number;
  margin?: number;
  rollover?: boolean;
  gatePass?: boolean;
}

export interface HorizonPrediction {
  horizon: "30m" | "60m";
  onnxFile: string;
  probs: [number, number, number, number, number];
  topClass: RegimeClassId;
  confidence: number;
  valRawLl: number;
  valVecLl: number;
  atr: number;
}

export interface RegimeSnapshot {
  symbol: string;
  barTimeUtc: string;
  lastEventUtc: string;
  barLocked: boolean;
  marketOpen?: boolean;
  session: string;
  ortLatencyMs: number;
  manifestTag: string;
  featureParity: string;
  ringBufferSize: number;
  spot: number;
  delta: number;
  deltaPct: number;
  h30: HorizonPrediction;
  h60: HorizonPrediction;
  bars: CandleBar[];
}

export const REGIME_META: Record<
  RegimeClassId,
  { label: string; short: string; hex: string; pillClass: string }
> = {
  0: {
    label: "0 clean bull",
    short: "0 CLEAN BULL",
    hex: "#16A34A",
    pillClass: "bg-[#0B2918] text-[#4ADE80] border-[#16A34A]",
  },
  1: {
    label: "1 sweep low->rally",
    short: "1 SWEEP LOW",
    hex: "#38BDF8",
    pillClass: "bg-[#0B2536] text-[#7DD3FC] border-[#38BDF8]",
  },
  2: {
    label: "2 clean bear",
    short: "2 CLEAN BEAR",
    hex: "#DC2626",
    pillClass: "bg-[#2D0F12] text-[#F87171] border-[#DC2626]",
  },
  3: {
    label: "3 sweep high->drop",
    short: "3 SWEEP HIGH",
    hex: "#D97706",
    pillClass: "bg-[#2B1B08] text-[#FBBF24] border-[#D97706]",
  },
  4: {
    label: "4 range/chop",
    short: "4 RANGE/CHOP",
    hex: "#64748B",
    pillClass: "bg-[#171E2B] text-[#94A3B8] border-[#64748B]",
  },
};
