"use client";

import React, { useState } from "react";
import { Users } from "lucide-react";
import { fmtNum, fmtTzs } from "./types";

interface ChartPoint {
  label: string;
  value: number;
}

interface DualChartPoint {
  label: string;
  primary: number;
  secondary: number;
}

/** Signature dual vertical rounded-pill bar chart matching the reference theme */
export function DualEarningsBarChart({
  title,
  primaryLabel,
  secondaryLabel,
  data,
  rangeSelector,
  isCurrency = true,
  height = 230,
}: {
  title: string;
  primaryLabel: string;
  secondaryLabel: string;
  data: DualChartPoint[];
  rangeSelector?: React.ReactNode;
  isCurrency?: boolean;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 640;
  const h = height;
  const padL = 44;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [Math.abs(d.primary), Math.abs(d.secondary)])
  );

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const step = plotW / Math.max(data.length, 1);
  const barW = Math.max(5, Math.min(9, step * 0.22));
  const gap = 3;
  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  const formatTick = (v: number) => {
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
    if (v >= 1_000) return `${Math.round(v / 1_000)}K`;
    return String(Math.round(v));
  };

  return (
    <div className="rounded-2xl border border-[#E8EDF3] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)] flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <h3 className="text-[15px] font-bold text-[#2D3B4E]">{title}</h3>
          {hovered && (
            <span className="text-[11px] font-semibold text-[#3B4B5E] bg-[#F2F5F9] px-2.5 py-0.5 rounded-full tabular-nums">
              {hovered.label}: {isCurrency ? fmtTzs(hovered.primary) : fmtNum(hovered.primary)} ·{" "}
              <span className="text-[#C4902F]">
                {isCurrency ? fmtTzs(hovered.secondary) : fmtNum(hovered.secondary)}
              </span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3 text-xs font-medium text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#3B4B5E]" />
              {primaryLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#F2C97D]" />
              {secondaryLabel}
            </span>
          </div>
          {rangeSelector}
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto">
        {ticks.map((t) => {
          const y = padT + plotH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={padL}
                x2={w - padR}
                y1={y}
                y2={y}
                stroke={t === 0 ? "#CBD5E1" : "#F1F5F9"}
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fill="#94A3B8"
                fontSize="10"
              >
                {formatTick(maxVal * t)}
              </text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const cx = padL + i * step + step / 2;
          const h1 = Math.max(3, (Math.abs(d.primary) / maxVal) * plotH);
          const h2 = Math.max(3, (Math.abs(d.secondary) / maxVal) * plotH);
          const isHov = hoverIdx === i;
          return (
            <g
              key={`${d.label}-${i}`}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              {isHov && (
                <rect
                  x={cx - step / 2 + 2}
                  y={padT}
                  width={step - 4}
                  height={plotH}
                  rx="8"
                  fill="#F8FAFC"
                />
              )}
              <rect
                x={cx - barW - gap / 2}
                y={padT + plotH - h1}
                width={barW}
                height={h1}
                rx={barW / 2}
                fill={d.primary < 0 ? "#E85D75" : "#3B4B5E"}
                opacity={isHov ? 1 : 0.92}
              />
              <rect
                x={cx + gap / 2}
                y={padT + plotH - h2}
                width={barW}
                height={h2}
                rx={barW / 2}
                fill="#F2C97D"
                opacity={isHov ? 1 : 0.92}
              />
              <text
                x={cx}
                y={h - 9}
                textAnchor="middle"
                fill={isHov ? "#2D3B4E" : "#94A3B8"}
                fontWeight={isHov ? "600" : "400"}
                fontSize="10"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Concentric Dual-Ring Radial Indicator (mirrors the reference "Attendance" card) */
export function ConcentricActivityRing({
  title,
  outerLabel,
  outerPct,
  innerLabel,
  innerPct,
}: {
  title: string;
  outerLabel: string;
  outerPct: number;
  innerLabel: string;
  innerPct: number;
}) {
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const o = clamp(outerPct);
  const inn = clamp(innerPct);
  const rOuter = 54;
  const rInner = 37;
  const cOuter = 2 * Math.PI * rOuter;
  const cInner = 2 * Math.PI * rInner;

  return (
    <div className="rounded-2xl border border-[#E8EDF3] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)] flex flex-col justify-between h-full">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[15px] font-bold text-[#2D3B4E]">{title}</h3>
        <span className="text-slate-300 tracking-widest text-xs select-none">•••</span>
      </div>

      <div className="relative flex items-center justify-center my-2">
        <svg viewBox="0 0 140 140" className="w-36 h-36 -rotate-90">
          {/* Outer track */}
          <circle cx="70" cy="70" r={rOuter} fill="none" stroke="#EEF2F6" strokeWidth="5" />
          <circle
            cx="70"
            cy="70"
            r={rOuter}
            fill="none"
            stroke="#3B4B5E"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={cOuter}
            strokeDashoffset={cOuter * (1 - o / 100)}
            className="transition-all duration-700"
          />
          {/* Inner track */}
          <circle cx="70" cy="70" r={rInner} fill="none" stroke="#F6F1E5" strokeWidth="5" />
          <circle
            cx="70"
            cy="70"
            r={rInner}
            fill="none"
            stroke="#F2C97D"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={cInner}
            strokeDashoffset={cInner * (1 - inn / 100)}
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-11 h-11 rounded-full bg-[#F4F6F9] flex items-center justify-center text-[#94A3B8]">
            <Users className="w-5 h-5" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-center pt-2">
        <div>
          <div className="text-[11px] font-medium text-[#94A3B8]">{outerLabel}</div>
          <div className="text-lg font-extrabold text-[#2D3B4E] tabular-nums">{o}%</div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-[#D1A249]">{innerLabel}</div>
          <div className="text-lg font-extrabold text-[#E2B256] tabular-nums">{inn}%</div>
        </div>
      </div>
    </div>
  );
}

export function AreaMetricChart({
  title,
  subtitle,
  data,
  isCurrency = false,
  accentColor = "#3B4B5E",
  height = 190,
}: {
  title: string;
  subtitle?: string;
  data: ChartPoint[];
  isCurrency?: boolean;
  accentColor?: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 520;
  const h = height;
  const padL = 12;
  const padR = 12;
  const padT = 18;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const values = data.map((d) => d.value);
  const minVal = Math.min(0, ...values);
  const maxVal = Math.max(1, ...values);
  const span = Math.max(1, maxVal - minVal);

  const coords = data.map((d, i) => {
    const x = data.length > 1 ? padL + (i / (data.length - 1)) * plotW : padL + plotW / 2;
    const y = padT + plotH - ((d.value - minVal) / span) * plotH;
    return { x, y, ...d };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");
  const baselineY = padT + plotH - ((0 - minVal) / span) * plotH;
  const areaPath =
    coords.length > 0
      ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${baselineY.toFixed(1)} L${coords[0].x.toFixed(1)},${baselineY.toFixed(1)} Z`
      : "";

  const total = values.reduce((a, b) => a + b, 0);
  const gradId = `mgr-grad-${title.replace(/[^a-zA-Z0-9]/g, "")}`;
  const hovered = hoverIdx !== null ? coords[hoverIdx] : null;

  return (
    <div className="rounded-2xl border border-[#E8EDF3] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)] flex flex-col">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="text-[14px] font-bold text-[#2D3B4E]">{title}</h3>
          {subtitle && <p className="text-xs text-[#94A3B8] mt-0.5">{subtitle}</p>}
        </div>
        <div className="text-right tabular-nums">
          <div className="text-sm font-extrabold text-[#2D3B4E]">
            {hovered
              ? isCurrency
                ? fmtTzs(hovered.value)
                : fmtNum(hovered.value)
              : isCurrency
              ? fmtTzs(total)
              : fmtNum(total)}
          </div>
          <div className="text-[11px] font-medium text-[#D1A249]">
            {hovered ? hovered.label : "14-day total"}
          </div>
        </div>
      </div>

      <div className="relative w-full">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentColor} stopOpacity="0.22" />
              <stop offset="100%" stopColor={accentColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + plotH * t;
            return (
              <line
                key={t}
                x1={padL}
                x2={w - padR}
                y1={y}
                y2={y}
                stroke="#EEF2F6"
                strokeWidth="1"
              />
            );
          })}

          {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={accentColor}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {coords.map((c, i) => (
            <g key={`${c.label}-${i}`}>
              {(hoverIdx === i || data.length <= 8) && (
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={hoverIdx === i ? 5 : 2.8}
                  fill="#ffffff"
                  stroke={accentColor}
                  strokeWidth="2.2"
                />
              )}
              <rect
                x={c.x - plotW / Math.max(data.length, 1) / 2}
                y={padT}
                width={plotW / Math.max(data.length, 1)}
                height={plotH + padB}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
              {(i === 0 || i === coords.length - 1 || i % Math.ceil(coords.length / 6) === 0) && (
                <text
                  x={c.x}
                  y={h - 6}
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="10"
                >
                  {c.label}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

export function BarMetricChart({
  title,
  subtitle,
  data,
  isCurrency = false,
  accentColor = "#F2C97D",
  height = 190,
}: {
  title: string;
  subtitle?: string;
  data: ChartPoint[];
  isCurrency?: boolean;
  accentColor?: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 520;
  const h = height;
  const padL = 10;
  const padR = 10;
  const padT = 18;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxVal = Math.max(1, ...data.map((d) => Math.abs(d.value)));
  const step = plotW / Math.max(data.length, 1);
  const barW = Math.max(6, Math.min(18, step * 0.45));
  const hovered = hoverIdx !== null ? data[hoverIdx] : null;
  const total = data.reduce((a, b) => a + b.value, 0);

  return (
    <div className="rounded-2xl border border-[#E8EDF3] bg-white p-5 shadow-[0_2px_14px_rgba(30,41,59,0.04)] flex flex-col">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="text-[14px] font-bold text-[#2D3B4E]">{title}</h3>
          {subtitle && <p className="text-xs text-[#94A3B8] mt-0.5">{subtitle}</p>}
        </div>
        <div className="text-right tabular-nums">
          <div className="text-sm font-extrabold text-[#2D3B4E]">
            {hovered
              ? isCurrency
                ? fmtTzs(hovered.value)
                : fmtNum(hovered.value)
              : isCurrency
              ? fmtTzs(total)
              : fmtNum(total)}
          </div>
          <div className="text-[11px] font-medium text-[#64748B]">
            {hovered ? hovered.label : "14-day total"}
          </div>
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto">
        {[0, 0.33, 0.66, 1].map((t) => (
          <line
            key={t}
            x1={padL}
            x2={w - padR}
            y1={padT + plotH * t}
            y2={padT + plotH * t}
            stroke="#EEF2F6"
            strokeWidth="1"
          />
        ))}
        {data.map((d, i) => {
          const bh = Math.max(3, (Math.abs(d.value) / maxVal) * plotH);
          const x = padL + i * step + (step - barW) / 2;
          const y = padT + plotH - bh;
          const fill = d.value < 0 ? "#E85D75" : accentColor;
          return (
            <g
              key={`${d.label}-${i}`}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={bh}
                rx={barW / 2}
                fill={fill}
                fillOpacity={hoverIdx === i ? 1 : 0.86}
              />
              {(i === 0 || i === data.length - 1 || i % Math.ceil(data.length / 6) === 0) && (
                <text
                  x={x + barW / 2}
                  y={h - 6}
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="10"
                >
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
