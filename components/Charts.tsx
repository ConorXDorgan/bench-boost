"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BUCKET_LABEL, parseManagementLevel } from "@/lib/format";
import type { ResourceListDto } from "@/lib/resourceDto";

const BUCKET_COLOR: Record<ResourceListDto["bucket"], string> = {
  available: "#00b5a0",
  coming: "#f39800",
  not_available: "#b4b4bb",
};

const INK = "#0a0a0a";
const MUTED = "#71717a";
const LINE = "#ececef";

interface ChartsProps {
  resources: ResourceListDto[];
}

const TOOLTIP_STYLE: React.CSSProperties = {
  background: "#ffffff",
  border: "1px solid #e8e8eb",
  borderRadius: 8,
  fontSize: 12,
  padding: "8px 10px",
  boxShadow: "0 8px 24px -8px rgba(10,10,10,0.18)",
};
const TOOLTIP_LABEL: React.CSSProperties = { color: INK, fontWeight: 600, marginBottom: 2 };

const AXIS_TICK = { fontSize: 11, fill: MUTED };
const CATEGORY_TICK = { fontSize: 11, fill: "#3f3f46" };

export default function Charts({ resources }: ChartsProps) {
  const bucketData = useMemo(() => {
    const counts = { available: 0, coming: 0, not_available: 0 };
    for (const r of resources) counts[r.bucket]++;
    return (Object.keys(counts) as Array<keyof typeof counts>).map((key) => ({
      key,
      name: BUCKET_LABEL[key],
      value: counts[key],
      color: BUCKET_COLOR[key],
    }));
  }, [resources]);
  const bucketTotal = bucketData.reduce((s, d) => s + d.value, 0);

  const timelineData = useMemo(() => buildTimelineBins(resources), [resources]);

  /** Top 8 practices (Org Unit L4) for available + coming people. */
  const practiceData = useMemo(() => {
    const counts = new Map<string, { available: number; coming: number }>();
    for (const r of resources) {
      if (r.bucket !== "available" && r.bucket !== "coming") continue;
      const key = r.orgUnitL4 ?? "(Unknown)";
      const cur = counts.get(key) ?? { available: 0, coming: 0 };
      cur[r.bucket]++;
      counts.set(key, cur);
    }
    return [...counts.entries()]
      .map(([name, v]) => ({ name, ...v, total: v.available + v.coming }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [resources]);

  const levelData = useMemo(() => buildLevelBreakdown(resources), [resources]);

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <ChartCard title="Bench distribution" subtitle="Everyone in the snapshot, by availability">
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
          <div className="relative h-[200px] w-[200px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={bucketData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={66}
                  outerRadius={92}
                  paddingAngle={2}
                  stroke="#ffffff"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {bucketData.map((d) => (
                    <Cell key={d.name} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-semibold tabular-nums tracking-tight">{bucketTotal}</span>
              <span className="text-[11px] uppercase tracking-[0.1em] text-[color:var(--acn-muted)]">people</span>
            </div>
          </div>
          <ul className="w-full space-y-2.5 text-sm">
            {bucketData.map((d) => {
              const pct = bucketTotal > 0 ? Math.round((d.value / bucketTotal) * 100) : 0;
              return (
                <li key={d.key} className="flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.color }} />
                  <span className="flex-1 text-[color:var(--acn-ink-2)]">{d.name}</span>
                  <span className="font-semibold tabular-nums">{d.value}</span>
                  <span className="w-10 text-right text-xs tabular-nums text-[color:var(--acn-muted)]">{pct}%</span>
                </li>
              );
            })}
          </ul>
        </div>
      </ChartCard>

      <ChartCard title="Time to staffability" subtitle="Weeks until each person can be staffed">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={timelineData} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={LINE} />
            <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} interval={0} />
            <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} allowDecimals={false} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={TOOLTIP_LABEL}
              cursor={{ fill: "#f6edff", opacity: 0.6 }}
              formatter={(value) => [`${value} people`, "Count"]}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={44}>
              {timelineData.map((d) => (
                <Cell key={d.label} fill={d.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Top practices on the bench"
        subtitle="Available and coming, top 8 practices"
        legend
      >
        <HorizontalStack data={practiceData} />
      </ChartCard>

      <ChartCard
        title="Bench by management level"
        subtitle="Available and coming, most senior at the top"
        legend
      >
        {levelData.length === 0 ? (
          <p className="py-12 text-center text-sm text-[color:var(--acn-muted)]">
            No level data on the bench right now.
          </p>
        ) : (
          <HorizontalStack data={levelData} />
        )}
      </ChartCard>
    </div>
  );
}

function HorizontalStack({ data }: { data: Array<{ name: string; available: number; coming: number }> }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(200, data.length * 28 + 32)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 8, left: 0, bottom: 0 }} barCategoryGap={6}>
        <CartesianGrid horizontal={false} stroke={LINE} />
        <XAxis type="number" tick={AXIS_TICK} axisLine={false} tickLine={false} allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="name"
          width={150}
          tick={CATEGORY_TICK}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v: string) => (v.length > 24 ? `${v.slice(0, 23)}…` : v)}
        />
        <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL} cursor={{ fill: "#f6edff", opacity: 0.6 }} />
        <Bar dataKey="available" stackId="s" name="Available" fill={BUCKET_COLOR.available} />
        <Bar dataKey="coming" stackId="s" name="Coming" fill={BUCKET_COLOR.coming} radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function ChartCard({
  title,
  subtitle,
  legend = false,
  children,
}: {
  title: string;
  subtitle?: string;
  legend?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="acn-card p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-[color:var(--acn-ink)]">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-[color:var(--acn-muted)]">{subtitle}</p>}
        </div>
        {legend && (
          <div className="flex items-center gap-3 text-[11px] text-[color:var(--acn-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: BUCKET_COLOR.available }} />
              Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: BUCKET_COLOR.coming }} />
              Coming
            </span>
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

/** Weeks-out bins, coloured from "now" (teal) through to "far off" (grey). */
function buildTimelineBins(resources: ResourceListDto[]) {
  const bins: Array<{ label: string; from: number; to: number; color: string; count: number }> = [
    { label: "Now", from: -Infinity, to: 0, color: "#00b5a0", count: 0 },
    { label: "1–2 wks", from: 1, to: 2, color: "#4cc9b9", count: 0 },
    { label: "3–4 wks", from: 3, to: 4, color: "#f39800", count: 0 },
    { label: "5–8 wks", from: 5, to: 8, color: "#f7b84d", count: 0 },
    { label: "9–12 wks", from: 9, to: 12, color: "#c9c9cf", count: 0 },
    { label: "13+ wks", from: 13, to: Infinity, color: "#a1a1aa", count: 0 },
  ];

  for (const r of resources) {
    if (r.weeksOut == null) continue;
    const w = r.weeksOut;
    for (const bin of bins) {
      if (w >= bin.from && w <= bin.to) {
        bin.count++;
        break;
      }
    }
  }
  return bins;
}

/**
 * Staffable people by Accenture management level, most senior first.
 * Lower level number = more senior; "Accenture Leadership" (no number)
 * sits above all numbered levels.
 */
function buildLevelBreakdown(resources: ResourceListDto[]) {
  type Row = { name: string; order: number; available: number; coming: number; total: number };
  const counts = new Map<string, Row>();

  for (const r of resources) {
    if (r.bucket !== "available" && r.bucket !== "coming") continue;
    const raw = r.managementLevel?.trim();
    const name = raw && raw.length > 0 ? raw : "(Unknown)";
    const order = raw ? (parseManagementLevel(raw).num ?? -1) : 99;
    const cur = counts.get(name) ?? { name, order, available: 0, coming: 0, total: 0 };
    if (r.bucket === "available") cur.available++;
    else cur.coming++;
    cur.total++;
    counts.set(name, cur);
  }

  // Vertical-layout bar charts draw the first item at the top.
  return [...counts.values()].sort((a, b) => a.order - b.order);
}
