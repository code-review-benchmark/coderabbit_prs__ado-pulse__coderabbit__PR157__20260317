"use client";

import { useState, useEffect, useCallback } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
  Legend,
} from "recharts";
import { SectionCard } from "../ui/SectionCard";
import { SkeletonTable } from "../SkeletonLoader";

interface AiAdoptionChartProps {
  adoHeaders: Record<string, string>;
  selectedTeam: string;
}

interface TrendPoint {
  date: string;
  aiPct: number;
  totalCommits: number;
}

// Forecast: ramp from 20% baseline to 70% EOY (dynamic year)
function generateForecast(): Array<{ date: string; forecast: number }> {
  const points: Array<{ date: string; forecast: number }> = [];
  const now = new Date();
  // Use current year if before Dec 31, otherwise next year
  const year = now.getMonth() === 11 && now.getDate() === 31 ? now.getFullYear() + 1 : now.getFullYear();
  const start = new Date(year, 2, 1); // Mar 1
  const end = new Date(year, 11, 31); // Dec 31
  const totalDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));

  for (let d = 0; d <= totalDays; d += 7) {
    const current = new Date(start.getTime() + d * 24 * 60 * 60 * 1000);
    const progress = d / totalDays;

    // Three-phase S-curve: Ramp (Mar-May), Acceleration (Jun-Sep), Steady State (Oct-Dec)
    let pct: number;
    if (progress < 0.25) {
      pct = 20 + 15 * (progress / 0.25);
    } else if (progress < 0.65) {
      pct = 35 + 27 * ((progress - 0.25) / 0.4);
    } else {
      pct = 62 + 8 * ((progress - 0.65) / 0.35);
    }

    const pad = (n: number) => String(n).padStart(2, "0");
    const dateStr = `${current.getFullYear()}-${pad(current.getMonth() + 1)}-${pad(current.getDate())}`;
    points.push({ date: dateStr, forecast: Math.round(pct * 10) / 10 });
  }
  return points;
}

const FORECAST = generateForecast();

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function AiAdoptionChart({ adoHeaders, selectedTeam }: AiAdoptionChartProps) {
  const [data, setData] = useState<TrendPoint[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState(false);
  const [days, setDays] = useState(90);

  const fetchTrend = useCallback(async () => {
    if (!selectedTeam) return;
    setLoading(true);
    setFetchError(false);
    try {
      const res = await fetch(
        `/api/trends/ai-adoption?team=${encodeURIComponent(selectedTeam)}&days=${days}`,
        { headers: adoHeaders, cache: "no-store" }
      );
      if (res.ok) {
        const json = await res.json();
        setData(json.points ?? []);
      } else {
        console.debug("AI adoption trend fetch failed:", res.status);
        setFetchError(true);
      }
    } catch {
      setFetchError(true);
    } finally {
      setLoading(false);
    }
  }, [selectedTeam, days, adoHeaders]);

  useEffect(() => {
    fetchTrend();
  }, [fetchTrend]);

  // Merge actual data with forecast
  const chartData = (() => {
    const merged = new Map<string, { date: string; actual?: number; forecast?: number }>();

    for (const f of FORECAST) {
      merged.set(f.date, { date: f.date, forecast: f.forecast });
    }

    if (data) {
      for (const p of data) {
        const existing = merged.get(p.date);
        if (existing) {
          existing.actual = p.aiPct;
        } else {
          merged.set(p.date, { date: p.date, actual: p.aiPct });
        }
      }
    }

    return [...merged.values()].sort((a, b) => a.date.localeCompare(b.date));
  })();

  const currentPct = data && data.length > 0 ? data[data.length - 1].aiPct : null;
  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <SectionCard
      title="AI Adoption — Actual vs. EOY Goal (Target 70% / Moonshot 80%)"
      subtitle="Baseline: 20% at measurement start / org repos only"
      headerRight={
        <div className="flex items-center gap-2">
          {fetchError && (
            <span className="text-[11px] text-pulse-amber">Actual data unavailable</span>
          )}
          {[30, 90, 180, 365].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-2 py-1 text-[11px] rounded cursor-pointer ${
                days === d
                  ? "bg-pulse-accent text-white"
                  : "text-pulse-muted hover:text-pulse-text"
              }`}
            >
              {d === 365 ? "1y" : `${d}d`}
            </button>
          ))}
        </div>
      }
    >
      <div className="p-5" data-testid="ai-adoption-chart">
        {loading && <SkeletonTable rows={3} />}
        {!loading && chartData.length === 0 && (
          <p className="text-center text-pulse-dim text-[13px] py-8">
            No snapshot data yet. Data will appear after the first scoring run.
          </p>
        )}
        {!loading && chartData.length > 0 && (
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData} margin={{ top: 10, right: 20, bottom: 5, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-pulse-border)" />
              <XAxis
                dataKey="date"
                tickFormatter={formatDate}
                tick={{ fontSize: 11, fill: "var(--color-pulse-muted)" }}
                interval="preserveStartEnd"
              />
              <YAxis
                domain={[0, 100]}
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fontSize: 11, fill: "var(--color-pulse-muted)" }}
                width={45}
              />
              <Tooltip
                formatter={(v: unknown, name: unknown) => [`${v}%`, name === "actual" ? "Actual AI %" : name === "forecast" ? "EOY Forecast" : String(name)]}
                labelFormatter={(label: unknown) => formatDate(String(label))}
                contentStyle={{ fontSize: 12, backgroundColor: "var(--color-pulse-card)", border: "1px solid var(--color-pulse-border)" }}
              />
              <Legend
                verticalAlign="bottom"
                height={36}
                formatter={(value: string) => {
                  const labels: Record<string, string> = {
                    actual: "Actual AI %",
                    forecast: "EOY Forecast (70%)",
                  };
                  return labels[value] ?? value;
                }}
              />

              {/* Target zone band: 65-70% */}
              <ReferenceArea y1={65} y2={70} fill="var(--color-pulse-green)" fillOpacity={0.08} />

              {/* Moonshot line at 80% */}
              <ReferenceLine
                y={80}
                stroke="var(--color-pulse-green)"
                strokeDasharray="4 4"
                strokeOpacity={0.3}
                label={{ value: "Moonshot 80%", position: "right", fontSize: 10, fill: "var(--color-pulse-dim)" }}
              />

              {/* Today marker */}
              {currentPct !== null && (
                <ReferenceLine
                  x={todayStr}
                  stroke="var(--color-pulse-accent)"
                  strokeDasharray="3 3"
                  label={{ value: `Today: ${currentPct}%`, position: "top", fontSize: 10, fill: "var(--color-pulse-accent)" }}
                />
              )}

              {/* Forecast line (dashed green) */}
              <Line
                type="monotone"
                dataKey="forecast"
                stroke="var(--color-pulse-green)"
                strokeDasharray="6 3"
                strokeWidth={2}
                dot={false}
                connectNulls
              />

              {/* Actual line (solid blue) */}
              <Line
                type="monotone"
                dataKey="actual"
                stroke="var(--color-pulse-accent)"
                strokeWidth={2}
                dot={{ r: 2 }}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </SectionCard>
  );
}
