"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import { ChartCanvas } from "./ChartCanvas";
import {
  REGIME_META,
  type CandleBar,
  type HorizonFilter,
  type HorizonPrediction,
  type RegimeClassId,
  type RegimeSnapshot,
} from "./types";

function buildMockSnapshot(): RegimeSnapshot {
  const seed = [
    0.35, -0.2, 0.45, 0.15, -0.4, 0.6, 0.25, -0.15, -0.35, 0.5, 0.4, -0.25,
    0.1, 0.55, -0.3, -0.45, 0.2, 0.65, 0.3, -0.1, 0.25, -0.5, 0.35, 0.4, -0.2,
    0.15, 0.55, -0.35, 0.45, 0.2, -0.3, 0.1, 0.5, -0.15, -0.25, 0.4, 0.3,
    -0.45, 0.25, 0.6, -0.2, 0.35, 0.15, -0.3, 0.45, 0.25, -0.1, 0.4, -0.25,
    0.3, 0.2, -0.15, 0.35, -0.2, 0.4, 0.65,
  ];
  const baseSec = Math.floor(Date.now() / 60000) * 60 - seed.length * 60;
  let price = 2635.8;
  const bars: CandleBar[] = seed.map((d, i) => {
    const open = price;
    const close = +(open + d).toFixed(2);
    const high = +(Math.max(open, close) + Math.abs(d) * 0.6 + 0.2).toFixed(2);
    const low = +(Math.min(open, close) - Math.abs(d) * 0.55 - 0.15).toFixed(2);
    const volume = +(0.65 + Math.abs(d) * 1.45 + (i % 5) * 0.14).toFixed(2);
    const regimeClass: RegimeClassId =
      i < 12 ? 0 : i < 20 ? 1 : i < 34 ? 2 : i < 42 ? 3 : 2;
    price = close;
    return { time: baseSec + i * 60, open, high, low, close, volume, regimeClass };
  });

  const last = bars[bars.length - 1];
  return {
    symbol: "XAU/USD",
    barTimeUtc: "16:36 UTC",
    lastEventUtc: "16:36:12 UTC",
    barLocked: true,
    session: "LDN/NY",
    ortLatencyMs: 0.04,
    manifestTag: "prod_2026_v2 · 102f",
    featureParity: "102/102 schema parity",
    ringBufferSize: 500,
    spot: last.close,
    delta: 3.42,
    deltaPct: 0.13,
    h30: {
      horizon: "30m",
      onnxFile: "cb_prod_30m.onnx",
      probs: [21.8, 14.2, 48.1, 13.2, 2.7],
      topClass: 2,
      confidence: 48.1,
      valRawLl: 1.423,
      valVecLl: 1.4199,
      atr: 2.85,
    },
    h60: {
      horizon: "60m",
      onnxFile: "cb_prod_60m.onnx",
      probs: [27.4, 15.1, 42.6, 10.8, 4.1],
      topClass: 2,
      confidence: 42.6,
      valRawLl: 1.3583,
      valVecLl: 1.355,
      atr: 4.2,
    },
    bars,
  };
}

function HorizonCard({
  pred,
  dimmed,
}: {
  pred: HorizonPrediction;
  dimmed: boolean;
}) {
  const topMeta = REGIME_META[pred.topClass];
  return (
    <article
      className={`flex flex-col gap-2.5 rounded-md border border-[#1E2638] bg-[#111622] p-3 transition-opacity ${
        dimmed ? "opacity-45" : "opacity-100"
      }`}
    >
      <header className="flex items-center justify-between border-b border-[#1E2638] pb-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[13px] font-semibold text-[#E6EDF3]">
            {pred.horizon} Horizon
          </h2>
          <span
            className="text-[11px] text-[#8B949E]"
            style={{ fontFamily: "var(--font-ml-mono), monospace" }}
          >
            {pred.onnxFile}
          </span>
        </div>
        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] tabular-nums ${topMeta.pillClass}`}
          style={{ fontFamily: "var(--font-ml-mono), monospace" }}
        >
          {topMeta.short} · {pred.confidence.toFixed(1)}%
        </span>
      </header>

      <div
        className="flex items-center justify-between rounded border border-[#1E2638] bg-[#0E131D] px-2 py-1 text-[11px] tabular-nums text-[#8B949E]"
        style={{ fontFamily: "var(--font-ml-mono), monospace" }}
      >
        <span>
          val_raw_ll{" "}
          <span className="text-[#E6EDF3]">{pred.valRawLl.toFixed(4)}</span>
        </span>
        <span>
          val_vec_ll{" "}
          <span className="text-[#4ADE80]">{pred.valVecLl.toFixed(4)}</span>
        </span>
      </div>

      <div className="flex flex-col gap-1.5 pt-0.5">
        {([0, 1, 2, 3, 4] as const).map((id) => {
          const pct = pred.probs[id];
          const isTop = id === pred.topClass;
          return (
            <div
              key={id}
              className="grid grid-cols-[136px_minmax(0,1fr)_48px] items-center gap-2 text-[11px]"
              style={{ fontFamily: "var(--font-ml-mono), monospace" }}
            >
              <span
                className={`truncate ${
                  isTop ? "font-semibold text-[#E6EDF3]" : "text-[#8B949E]"
                }`}
              >
                {REGIME_META[id].label}
              </span>
              <div className="h-2 overflow-hidden rounded-sm border border-[#1E2638] bg-[#151B28]">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${Math.min(100, Math.max(0, pct))}%`,
                    backgroundColor: REGIME_META[id].hex,
                  }}
                />
              </div>
              <span
                className={`text-right tabular-nums ${
                  isTop ? "font-semibold text-[#E6EDF3]" : "text-[#E6EDF3]"
                }`}
              >
                {pct.toFixed(1)}%
              </span>
            </div>
          );
        })}
      </div>
    </article>
  );
}

export function RegimeTerminal() {
  const initial = useMemo(() => buildMockSnapshot(), []);
  const [data, setData] = useState<RegimeSnapshot>(initial);
  const [horizon, setHorizon] = useState<HorizonFilter>("both");
  const [barLocked, setBarLocked] = useState(true);
  const [sseState, setSseState] = useState<"MOCK" | "LIVE" | "DELAYED">("MOCK");
  const [ageSec, setAgeSec] = useState(12);

  useEffect(() => {
    const streamUrl = process.env.NEXT_PUBLIC_ML_STREAM_URL;
    if (!streamUrl) return;

    let lastMsgMs = Date.now();
    const es = new EventSource(streamUrl);

    es.onopen = () => setSseState("LIVE");
    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as RegimeSnapshot;
        lastMsgMs = Date.now();
        setAgeSec(0);
        setSseState("LIVE");
        setData(parsed);
        setBarLocked(parsed.barLocked);
      } catch {
        // Ignore malformed frames
      }
    };
    es.onerror = () => setSseState("DELAYED");

    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - lastMsgMs) / 1000);
      setAgeSec(elapsed);
      if (elapsed > 90) setSseState("DELAYED");
    }, 1000);

    return () => {
      clearInterval(timer);
      es.close();
    };
  }, []);

  const aligned = data.h30.topClass === data.h60.topClass;
  const isStale = sseState === "DELAYED";

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0E14]">
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#1E2638] bg-[#111622] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="flex items-center gap-1.5 rounded border border-[#1E2638] bg-[#151B28] px-2 py-1 text-xs tabular-nums"
            style={{ fontFamily: "var(--font-ml-mono), monospace" }}
          >
            <span className="font-semibold text-[#E6EDF3]">{data.symbol}</span>
            <span className="text-[#2A354D]">|</span>
            <span className="inline-flex items-center gap-1 text-[#4ADE80]">
              <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
              1M LIVE
            </span>
          </div>

          <div
            role="group"
            aria-label="Horizon filter"
            className="inline-flex items-center gap-1 rounded border border-[#1E2638] bg-[#0E131D] p-0.5 text-xs"
            style={{ fontFamily: "var(--font-ml-mono), monospace" }}
          >
            {(["30m", "60m", "both"] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizon(h)}
                className={`rounded-sm px-2 py-0.5 transition-colors ${
                  horizon === h
                    ? "border border-[#38BDF8] bg-[#0B2536] text-[#7DD3FC]"
                    : "text-[#8B949E] hover:text-[#E6EDF3]"
                }`}
              >
                {h === "both" ? "Both" : h}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setBarLocked((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] tabular-nums transition-colors ${
              barLocked
                ? "border-[#16A34A] bg-[#0B2918] text-[#4ADE80]"
                : "border-[#D97706] bg-[#2B1B08] text-[#FBBF24]"
            }`}
            style={{ fontFamily: "var(--font-ml-mono), monospace" }}
          >
            {barLocked ? (
              <Lock className="h-3 w-3" />
            ) : (
              <Unlock className="h-3 w-3" />
            )}
            {barLocked ? `LOCKED @ ${data.barTimeUtc}` : "INTRABAR PROVISIONAL"}
          </button>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          <div
            className="flex items-baseline gap-2 tabular-nums"
            style={{ fontFamily: "var(--font-ml-mono), monospace" }}
          >
            <span className="text-lg font-semibold tracking-tight text-[#E6EDF3]">
              {data.spot.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
            <span
              className={`text-xs ${
                data.delta >= 0 ? "text-[#4ADE80]" : "text-[#F87171]"
              }`}
            >
              {data.delta >= 0 ? "+" : ""}
              {data.delta.toFixed(2)} ({data.delta >= 0 ? "+" : ""}
              {data.deltaPct.toFixed(2)}%)
            </span>
          </div>

          <span
            className="rounded border border-[#1E2638] bg-[#151B28] px-2 py-0.5 text-[11px] text-[#8B949E]"
            style={{ fontFamily: "var(--font-ml-mono), monospace" }}
          >
            {data.session}
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] ${
              aligned
                ? "border-[#16A34A] bg-[#0B2918] text-[#4ADE80]"
                : "border-[#D97706] bg-[#2B1B08] text-[#FBBF24]"
            }`}
            style={{ fontFamily: "var(--font-ml-mono), monospace" }}
          >
            <CheckCircle2 className="h-3 w-3" />
            {aligned ? "ALIGNED" : "CONFLICT"}
          </span>
        </div>

        <div
          className="flex items-center gap-2 text-[11px] tabular-nums"
          style={{ fontFamily: "var(--font-ml-mono), monospace" }}
        >
          <button
            type="button"
            onClick={() =>
              setSseState((s) => (s === "DELAYED" ? "LIVE" : "DELAYED"))
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 ${
              isStale
                ? "border-[#D97706] bg-[#2B1B08] text-[#FBBF24]"
                : "border-[#16A34A] bg-[#0B2918] text-[#4ADE80]"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isStale ? "bg-[#D97706]" : "bg-[#16A34A]"
              }`}
            />
            SSE: {sseState}
          </button>

          <div className="hidden items-center gap-1 rounded border border-[#1E2638] bg-[#151B28] px-2 py-0.5 text-[#8B949E] xl:flex">
            <span>AGE</span>
            <span className={isStale ? "text-[#FBBF24]" : "text-[#E6EDF3]"}>
              {isStale ? ">90s" : `${ageSec}s`}
            </span>
          </div>

          <div className="hidden items-center gap-1 rounded border border-[#1E2638] bg-[#151B28] px-2 py-0.5 text-[#8B949E] sm:flex">
            <span>ORT</span>
            <span className="text-[#E6EDF3]">
              {data.ortLatencyMs.toFixed(2)}ms
            </span>
          </div>

          <div className="hidden items-center gap-1 rounded border border-[#1E2638] bg-[#151B28] px-2 py-0.5 text-[#8B949E] lg:flex">
            {data.manifestTag}
          </div>

          <div
            title="Cloudflare Tunnel · GET /stream"
            className="hidden items-center gap-1 rounded border border-[#1E2638] bg-[#151B28] px-2 py-0.5 text-[#8B949E] xl:inline-flex"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
            Caddy /stream
          </div>
        </div>
      </header>

      {isStale && (
        <div
          role="region"
          aria-label="Stale feed alert"
          className="flex items-center justify-between gap-3 border-b border-[#D97706] bg-[#2B1B08] px-4 py-1.5 text-xs text-[#FBBF24]"
          style={{ fontFamily: "var(--font-ml-mono), monospace" }}
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" />
            SSE DELAYED (&gt;90s) — SHOWING LAST LOCKED SNAPSHOT
          </div>
          <button
            type="button"
            onClick={() => setSseState("LIVE")}
            className="rounded border border-[#D97706] px-2 py-0.5 text-[11px] hover:bg-[#151B28]"
          >
            Restore Live
          </button>
        </div>
      )}

      <main className="grid flex-1 grid-cols-1 gap-px bg-[#1E2638] lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <ChartCanvas
          bars={data.bars}
          horizon={horizon}
          atr30={data.h30.atr}
          atr60={data.h60.atr}
          barLocked={barLocked}
        />

        <aside className="flex flex-col gap-3 bg-[#0E131D] p-3">
          <HorizonCard pred={data.h30} dimmed={horizon === "60m"} />
          <HorizonCard pred={data.h60} dimmed={horizon === "30m"} />

          <article className="mt-auto flex flex-col gap-2.5 rounded-md border border-[#1E2638] bg-[#111622] p-3">
            <header className="flex items-center justify-between border-b border-[#1E2638] pb-2">
              <h2 className="text-[13px] font-semibold text-[#E6EDF3]">
                Pipeline Diagnostics
              </h2>
              <span
                className="text-[11px] text-[#8B949E]"
                style={{ fontFamily: "var(--font-ml-mono), monospace" }}
              >
                mahekpokar.com/ml-live
              </span>
            </header>

            <div
              className="grid grid-cols-2 gap-1.5 text-[11px] tabular-nums"
              style={{ fontFamily: "var(--font-ml-mono), monospace" }}
            >
              <div className="flex flex-col gap-0.5 rounded border border-[#1E2638] bg-[#0E131D] p-2">
                <span className="text-[#8B949E]">LAST SSE EVENT</span>
                <span className="text-[#E6EDF3]">{data.lastEventUtc}</span>
              </div>
              <div className="flex flex-col gap-0.5 rounded border border-[#1E2638] bg-[#0E131D] p-2">
                <span className="text-[#8B949E]">SCHEMA PARITY</span>
                <span className="text-[#4ADE80]">{data.featureParity}</span>
              </div>
              <div className="flex flex-col gap-0.5 rounded border border-[#1E2638] bg-[#0E131D] p-2">
                <span className="text-[#8B949E]">RING BUFFER</span>
                <span className="text-[#E6EDF3]">{data.ringBufferSize} bars</span>
              </div>
              <div className="flex flex-col gap-0.5 rounded border border-[#1E2638] bg-[#0E131D] p-2">
                <span className="text-[#8B949E]">ORIGIN / RUNTIME</span>
                <span className="text-[#E6EDF3]">kaal-vnic · ORT CPU</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[#1E2638] pt-2 text-[11px] text-[#8B949E]">
              <span>Signals lock on bar close · No auto-execution</span>
              <span style={{ fontFamily: "var(--font-ml-mono), monospace" }}>
                POST /ingest -&gt; SSE
              </span>
            </div>
          </article>
        </aside>
      </main>
    </div>
  );
}
