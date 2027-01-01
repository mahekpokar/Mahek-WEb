"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createChart,
  ColorType,
  CrosshairMode,
  LineStyle,
  type AutoscaleInfo,
  type IChartApi,
  type ISeriesApi,
  type Logical,
  type UTCTimestamp,
} from "lightweight-charts";
import { Layers, Maximize2, Minus, Plus } from "lucide-react";
import {
  REGIME_META,
  type CandleBar,
  type HorizonFilter,
} from "./types";

interface ChartCanvasProps {
  bars: CandleBar[];
  horizon: HorizonFilter;
  atr30: number;
  atr60: number;
  barLocked: boolean;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isStrongBar(b: CandleBar): boolean {
  if (b.regimeClass === 4) return false;
  return b.gatePass !== false;
}

export function ChartCanvas({
  bars,
  horizon,
  atr30,
  atr60,
  barLocked,
}: ChartCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const regimeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const fittedOnceRef = useRef(false);

  const [show30m, setShow30m] = useState(true);
  const [show60m, setShow60m] = useState(true);
  const [showShading, setShowShading] = useState(true);
  const [hovered, setHovered] = useState<CandleBar | null>(null);

  const activeBar = hovered ?? bars[bars.length - 1];

  const stateRef = useRef({
    bars,
    horizon,
    atr30,
    atr60,
    show30m,
    show60m,
    showShading,
  });
  stateRef.current = {
    bars,
    horizon,
    atr30,
    atr60,
    show30m,
    show60m,
    showShading,
  };

  const drawOverlay = useCallback(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const canvas = overlayRef.current;
    const container = containerRef.current;
    if (!chart || !candleSeries || !canvas || !container) return;

    const {
      bars: curBars,
      horizon: curHorizon,
      atr30: curAtr30,
      atr60: curAtr60,
      show30m: curShow30,
      show60m: curShow60,
      showShading: curShading,
    } = stateRef.current;

    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width <= 0 || height <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    if (
      canvas.width !== Math.round(width * dpr) ||
      canvas.height !== Math.round(height * dpr)
    ) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    if (curBars.length === 0) {
      ctx.restore();
      return;
    }

    const rightAxisW = chart.priceScale("right").width?.() || 68;
    const timeAxisH = chart.timeScale().height?.() || 26;
    const plotW = Math.max(0, width - rightAxisW);
    const plotH = Math.max(0, height - timeAxisH);

    // Clip strictly to the candlestick plot area (never cover axes)
    ctx.beginPath();
    ctx.rect(0, 0, plotW, plotH);
    ctx.clip();

    const ts = chart.timeScale();
    const lastIdx = curBars.length - 1;
    const lastX = ts.logicalToCoordinate(lastIdx as Logical);
    const prevX =
      curBars.length > 1
        ? ts.logicalToCoordinate((lastIdx - 1) as Logical)
        : null;
    const barStep =
      lastX !== null && prevX !== null ? Math.max(4, lastX - prevX) : 12;

    // 1. Vertical Regime Shading Bands (merged by contiguous class)
    if (curShading) {
      const bandBottom = plotH * 0.82;
      let segStart = 0;
      while (segStart < curBars.length) {
        const cls = curBars[segStart].regimeClass;
        const strong = isStrongBar(curBars[segStart]);
        let segEnd = segStart;
        while (
          segEnd + 1 < curBars.length &&
          curBars[segEnd + 1].regimeClass === cls &&
          isStrongBar(curBars[segEnd + 1]) === strong
        ) {
          segEnd++;
        }
        const rawLeft = ts.logicalToCoordinate(segStart as Logical);
        const rawRight = ts.logicalToCoordinate(segEnd as Logical);
        const xCenterLeft =
          rawLeft !== null
            ? rawLeft
            : lastX !== null
              ? lastX - (lastIdx - segStart) * barStep
              : null;
        const xCenterRight =
          rawRight !== null
            ? rawRight
            : lastX !== null
              ? lastX - (lastIdx - segEnd) * barStep
              : null;
        const xLeft = xCenterLeft !== null ? xCenterLeft - barStep / 2 : null;
        const xRight = xCenterRight !== null ? xCenterRight + barStep / 2 : null;
        if (xLeft !== null && xRight !== null && xRight > 0 && xLeft < plotW) {
          const rx = Math.max(0, xLeft);
          const rw = Math.min(plotW, xRight) - rx;
          if (rw > 0) {
            const bandAlpha = cls === 4 ? 0.045 : strong ? 0.16 : 0.08;
            const topAlpha = cls === 4 ? 0.18 : strong ? 0.85 : 0.32;
            ctx.fillStyle = hexToRgba(REGIME_META[cls].hex, bandAlpha);
            ctx.fillRect(rx, 0, rw, bandBottom);
            ctx.fillStyle = hexToRgba(REGIME_META[cls].hex, topAlpha);
            ctx.fillRect(rx, 0, rw, 2);
          }
        }
        segStart = segEnd + 1;
      }
    }

    if (lastX === null) {
      ctx.restore();
      return;
    }

    const lastClose = curBars[lastIdx].close;
    const dividerX = Math.round(lastX + barStep * 0.65) + 0.5;

    // 2. Forward Projection Zone Divider
    if (dividerX > 0 && dividerX < plotW) {
      ctx.save();
      ctx.strokeStyle = "#2A354D";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(dividerX, 0);
      ctx.lineTo(dividerX, plotH);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Forward ATR-Scaled Regime Envelope Boxes (+30m and +60m)
    const showBox30 =
      curShow30 && (curHorizon === "30m" || curHorizon === "both");
    const showBox60 =
      curShow60 && (curHorizon === "60m" || curHorizon === "both");

    const boxW = Math.max(54, Math.min(76, Math.round(barStep * 4.4)));
    const boxGap = 10;

    const drawBox = (
      x: number,
      atr: number,
      strokeColor: string,
      topLabel: string,
      topTextColor: string,
      botLabel: string
    ) => {
      const yTop = candleSeries.priceToCoordinate(lastClose + atr);
      const yBot = candleSeries.priceToCoordinate(lastClose - atr);
      if (yTop === null || yBot === null) return;

      const top = Math.min(yTop, yBot);
      const h = Math.max(20, Math.abs(yBot - yTop));

      ctx.save();
      ctx.fillStyle = hexToRgba(strokeColor, 0.09);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 3]);

      ctx.beginPath();
      ctx.roundRect(x, top, boxW, h, 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = topTextColor;
      ctx.fillText(topLabel, x + 7, top + 16);

      if (h > 36) {
        ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = "#8B949E";
        ctx.fillText(botLabel, x + 7, top + h - 8);
      }
      ctx.restore();
    };

    let nextX = Math.round(dividerX + 10);
    if (showBox30) {
      drawBox(nextX, curAtr30, "#38BDF8", "+30m", "#7DD3FC", "±1.0 ATR");
      nextX += boxW + boxGap;
    }
    if (showBox60) {
      drawBox(nextX, curAtr60, "#D97706", "+60m", "#FBBF24", "±1.5 ATR");
    }

    ctx.restore();
  }, []);

  const scheduleDraw = useCallback(() => {
    requestAnimationFrame(drawOverlay);
  }, [drawOverlay]);

  const resetView = useCallback(() => {
    const chart = chartRef.current;
    const count = stateRef.current.bars.length;
    if (!chart || count === 0) return;
    chart.priceScale("right").applyOptions({ autoScale: true });
    chart.timeScale().setVisibleLogicalRange({
      from: -0.5,
      to: count + 14,
    });
    scheduleDraw();
  }, [scheduleDraw]);

  // 1. Mount Lightweight Charts once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: "#0E131D" },
        textColor: "#8B949E",
        fontFamily: "var(--font-ml-mono), monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "#1E2638", style: LineStyle.Dotted },
        horzLines: { color: "#1E2638" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "#8B949E", style: LineStyle.Dashed, width: 1 },
        horzLine: { color: "#8B949E", style: LineStyle.Dashed, width: 1 },
      },
      rightPriceScale: {
        borderColor: "#1E2638",
        scaleMargins: { top: 0.08, bottom: 0.22 },
      },
      timeScale: {
        borderColor: "#1E2638",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 14,
      },
      width: el.clientWidth,
      height: el.clientHeight,
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: "#16A34A",
      downColor: "#DC2626",
      borderUpColor: "#16A34A",
      borderDownColor: "#DC2626",
      wickUpColor: "#16A34A",
      wickDownColor: "#DC2626",
      priceLineColor: "#38BDF8",
      priceLineStyle: LineStyle.Dotted,
      autoscaleInfoProvider: (
        original: () => AutoscaleInfo | null
      ): AutoscaleInfo | null => {
        const res = original();
        if (!res) return res;
        const s = stateRef.current;
        if (s.bars.length === 0) return res;

        const lastClose = s.bars[s.bars.length - 1].close;
        let maxAtr = 0;
        if (s.show30m && (s.horizon === "30m" || s.horizon === "both")) {
          maxAtr = Math.max(maxAtr, s.atr30);
        }
        if (s.show60m && (s.horizon === "60m" || s.horizon === "both")) {
          maxAtr = Math.max(maxAtr, s.atr60);
        }
        if (maxAtr <= 0) return res;

        return {
          ...res,
          priceRange: {
            minValue: Math.min(res.priceRange.minValue, lastClose - maxAtr - 0.6),
            maxValue: Math.max(res.priceRange.maxValue, lastClose + maxAtr + 0.6),
          },
        };
      },
    });

    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0.048 },
    });

    const regimeSeries = chart.addHistogramSeries({
      priceFormat: { type: "price", precision: 0, minMove: 1 },
      priceScaleId: "regime-ribbon",
      base: 0,
      lastValueVisible: false,
      priceLineVisible: false,
      autoscaleInfoProvider: () => ({
        priceRange: { minValue: 0, maxValue: 1 },
      }),
    });
    regimeSeries.priceScale().applyOptions({
      visible: false,
      scaleMargins: { top: 0.962, bottom: 0 },
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    regimeSeriesRef.current = regimeSeries;

    const onRangeChange = () => scheduleDraw();
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRangeChange);

    const onInteract = () => scheduleDraw();
    el.addEventListener("pointermove", onInteract);
    el.addEventListener("wheel", onInteract, { passive: true });

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
          scheduleDraw();
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      el.removeEventListener("pointermove", onInteract);
      el.removeEventListener("wheel", onInteract);
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRangeChange);
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      regimeSeriesRef.current = null;
      fittedOnceRef.current = false;
    };
  }, [scheduleDraw]);

  // 2. Sync bars & crosshair readout
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    const regimeSeries = regimeSeriesRef.current;
    if (!chart || !candleSeries || !volumeSeries || !regimeSeries || bars.length === 0) return;

    candleSeries.setData(
      bars.map((b) => ({
        time: b.time as UTCTimestamp,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      }))
    );

    volumeSeries.setData(
      bars.map((b) => ({
        time: b.time as UTCTimestamp,
        value: b.volume,
        color:
          b.close >= b.open
            ? "rgba(22, 163, 74, 0.42)"
            : "rgba(220, 38, 38, 0.42)",
      }))
    );

    regimeSeries.setData(
      bars.map((b) => {
        const strong = isStrongBar(b);
        const alpha = b.regimeClass === 4 ? 0.45 : strong ? 0.95 : 0.36;
        return {
          time: b.time as UTCTimestamp,
          value: 1,
          color: hexToRgba(REGIME_META[b.regimeClass].hex, alpha),
        };
      })
    );

    if (!fittedOnceRef.current) {
      fittedOnceRef.current = true;
      chart.timeScale().setVisibleLogicalRange({
        from: -0.5,
        to: bars.length + 14,
      });
    }

    const byTime = new Map(bars.map((b) => [b.time, b]));
    const onCrosshair = (param: { time?: unknown }) => {
      if (typeof param.time === "number") {
        setHovered(byTime.get(param.time) ?? null);
      } else {
        setHovered(null);
      }
      scheduleDraw();
    };
    chart.subscribeCrosshairMove(onCrosshair);
    scheduleDraw();

    return () => {
      chart.unsubscribeCrosshairMove(onCrosshair);
    };
  }, [bars, scheduleDraw]);

  // 3. Re-scale & redraw when envelope toggles or horizon change
  useEffect(() => {
    chartRef.current?.priceScale("right").applyOptions({ autoScale: true });
    scheduleDraw();
  }, [horizon, show30m, show60m, showShading, atr30, atr60, scheduleDraw]);

  const zoom = (delta: number) => {
    const ts = chartRef.current?.timeScale();
    if (!ts) return;
    const range = ts.getVisibleLogicalRange();
    if (!range) return;
    ts.setVisibleLogicalRange({
      from: range.from + delta,
      to: range.to - delta * 0.2,
    });
    scheduleDraw();
  };

  const fmtUtc = (sec: number) => {
    const d = new Date(sec * 1000);
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(
      d.getUTCMinutes()
    ).padStart(2, "0")} UTC`;
  };

  return (
    <section className="flex min-w-0 flex-col bg-[#0B0E14]">
      <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-[#1E2638] bg-[#111622] px-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => zoom(-6)}
              aria-label="Zoom out"
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#1E2638] bg-[#151B28] text-[#8B949E] hover:border-[#2A354D] hover:text-[#E6EDF3]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => zoom(6)}
              aria-label="Zoom in"
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#1E2638] bg-[#151B28] text-[#8B949E] hover:border-[#2A354D] hover:text-[#E6EDF3]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={resetView}
              aria-label="Fit chart"
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#1E2638] bg-[#151B28] text-[#8B949E] hover:border-[#2A354D] hover:text-[#E6EDF3]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {activeBar && (
            <div
              className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-[#8B949E]"
              style={{ fontFamily: "var(--font-ml-mono), monospace" }}
            >
              <span className="text-[#E6EDF3]">{fmtUtc(activeBar.time)}</span>
              <span>
                O <span className="text-[#E6EDF3]">{activeBar.open.toFixed(2)}</span>
              </span>
              <span>
                H <span className="text-[#E6EDF3]">{activeBar.high.toFixed(2)}</span>
              </span>
              <span>
                L <span className="text-[#E6EDF3]">{activeBar.low.toFixed(2)}</span>
              </span>
              <span>
                C{" "}
                <span
                  className={
                    activeBar.close >= activeBar.open
                      ? "text-[#4ADE80]"
                      : "text-[#F87171]"
                  }
                >
                  {activeBar.close.toFixed(2)}
                </span>
              </span>
              <span>
                VOL{" "}
                <span className="text-[#E6EDF3]">
                  {activeBar.volume.toFixed(2)}K
                </span>
              </span>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShow30m((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-xs font-medium transition-colors ${
              show30m
                ? "border-[#38BDF8] bg-[#0B2536] text-[#7DD3FC]"
                : "border-[#1E2638] bg-[#151B28] text-[#8B949E]"
            }`}
          >
            <span className="h-2 w-2 rounded-sm bg-[#38BDF8]" />
            30m Envelope
          </button>
          <button
            type="button"
            onClick={() => setShow60m((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-xs font-medium transition-colors ${
              show60m
                ? "border-[#D97706] bg-[#2B1B08] text-[#FBBF24]"
                : "border-[#1E2638] bg-[#151B28] text-[#8B949E]"
            }`}
          >
            <span className="h-2 w-2 rounded-sm bg-[#D97706]" />
            60m Envelope
          </button>
          <button
            type="button"
            onClick={() => setShowShading((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-xs font-medium transition-colors ${
              showShading
                ? "border-[#2A354D] bg-[#151B28] text-[#E6EDF3]"
                : "border-[#1E2638] bg-[#0E131D] text-[#8B949E]"
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-[#38BDF8]" />
            Regime Shading
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-2">
        <div className="relative min-h-[480px] flex-1 overflow-hidden rounded border border-[#1E2638] bg-[#0E131D]">
          <div ref={containerRef} className="h-full w-full" />
          <canvas
            ref={overlayRef}
            className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
          />

          <div
            className="pointer-events-none absolute right-20 top-2 z-10 flex flex-col items-end gap-1 text-[11px]"
            style={{ fontFamily: "var(--font-ml-mono), monospace" }}
          >
            <span className="rounded border border-[#1E2638] bg-[#111622]/90 px-2 py-0.5 text-[#8B949E]">
              ATR Envelope (Not Price Target)
            </span>
            <span
              className={`rounded border px-2 py-0.5 ${
                barLocked
                  ? "border-[#16A34A] bg-[#0B2918]/90 text-[#4ADE80]"
                  : "border-[#D97706] bg-[#2B1B08]/90 text-[#FBBF24]"
              }`}
            >
              {barLocked ? "CLOSED BAR LOCKED" : "INTRABAR PROVISIONAL"}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 rounded border border-[#1E2638] bg-[#111622] p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8B949E]">
                5-Class Rolling Regime Ribbon (1M Aligned)
              </span>
              <div
                className="flex flex-wrap items-center gap-3 text-[11px] text-[#8B949E]"
                style={{ fontFamily: "var(--font-ml-mono), monospace" }}
              >
                {([0, 1, 2, 3, 4] as const).map((id) => (
                  <span key={id} className="inline-flex items-center gap-1">
                    <span
                      className="h-2 w-2 rounded-sm"
                      style={{ backgroundColor: REGIME_META[id].hex }}
                    />
                    {REGIME_META[id].short}
                  </span>
                ))}
              </div>
            </div>
            <span
              className="text-[11px] tabular-nums text-[#8B949E]"
              style={{ fontFamily: "var(--font-ml-mono), monospace" }}
            >
              {bars.length} bars
            </span>
          </div>


        </div>
      </div>
    </section>
  );
}
