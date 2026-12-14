"use client";

import { useMemo } from "react";
import type { ResourceListDto } from "@/lib/resourceDto";

/* Insights charts — port of the Claude Design mock-up.
   Plain divs + flex, no chart library. Colours come from CSS vars in globals.css. */

type Bucket = ResourceListDto["bucket"];
type Resource = ResourceListDto;

const COLOR: Record<Bucket | "accent" | "accentSoft", string> = {
  available: "var(--chart-available)",
  coming: "var(--chart-coming)",
  not_available: "var(--chart-not-available)",
  accent: "var(--chart-accent)",
  accentSoft: "var(--chart-accent-soft)",
};
const LABEL: Record<Bucket, string> = {
  available: "Available",
  coming: "Coming",
  not_available: "Not available",
};

const ADVANCED = new Set(["Advanced", "Expert", "Master"]);
const SKILL_RE = /^\s*\d+\s*-\s*(.+?)\s*\(([A-Za-z]+)\)\s*$/;
const MONTH = new Intl.DateTimeFormat("en-IE", { month: "short", timeZone: "UTC" });
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
const isFree = (r: Resource) => r.bucket === "available" || r.bucket === "coming";

function parseSkills(s: string | null) {
  if (!s) return [];
  return s
    .split("|")
    .map((part) => SKILL_RE.exec(part))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ name: m[1], level: m[2] }));
}

function levelParts(level: string | null) {
  const m = level ? /^(\d+)\s*-\s*(.+)$/.exec(level) : null;
  return m ? { order: Number(m[1]), label: `${m[1]} · ${m[2]}` } : { order: 99, label: level ?? "Unknown" };
}

type Pair = { name: string; available: number; coming: number };
function groupFree(rs: Resource[], key: (r: Resource) => string) {
  const map = new Map<string, Pair>();
  for (const r of rs) {
    if (!isFree(r)) continue;
    const k = key(r);
    const row = map.get(k) ?? { name: k, available: 0, coming: 0 };
    row[r.bucket as "available" | "coming"]++;
    map.set(k, row);
  }
  return [...map.values()];
}

/* ------------------------------------------------------------------ data */

export function useInsights(resources: Resource[], snapshotDate: string, allResources?: Resource[]) {
  return useMemo(() => {
    const total = resources.length;
    const counts: Record<Bucket, number> = { available: 0, coming: 0, not_available: 0 };
    for (const r of resources) counts[r.bucket]++;
    const comingWithin4 = resources.filter((r) => r.bucket === "coming" && r.weeksOut != null && r.weeksOut <= 4).length;
    const farOut = resources.filter((r) => r.bucket === "not_available" && (r.weeksOut ?? 0) >= 13).length;

    // When people become staffable: Now, 1..12, 13+
    const weeks = Array.from({ length: 14 }, (_, i) => ({
      label: i === 0 ? "Now" : i === 13 ? "13+" : String(i),
      available: 0,
      coming: 0,
      not_available: 0,
    }));
    let noDate = 0;
    for (const r of resources) {
      let w = r.weeksOut;
      if (w == null) {
        if (r.bucket !== "available") { noDate++; continue; }
        w = 0;
      }
      weeks[w <= 0 ? 0 : w >= 13 ? 13 : w][r.bucket]++;
    }

    // Roll-offs: 6 months starting with the snapshot month
    const start = new Date(snapshotDate);
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
      return { key: d.toISOString().slice(0, 7), label: MONTH.format(d), confirmed: 0, unconfirmed: 0 };
    });
    const monthIndex = new Map(months.map((m, i) => [m.key, i]));
    for (const r of resources) {
      const i = r.currentProjectEnd ? monthIndex.get(r.currentProjectEnd.slice(0, 7)) : undefined;
      if (i === undefined) continue;
      if (r.rollOffConfirmed?.toUpperCase() === "Y") months[i].confirmed++;
      else months[i].unconfirmed++;
    }
    const rollTotal = months.reduce((s, m) => s + m.confirmed + m.unconfirmed, 0);
    const rollConfirmed = months.reduce((s, m) => s + m.confirmed, 0);

    // Top skills among available + coming
    const skillMap = new Map<string, { name: string; n: number; adv: number }>();
    for (const r of resources) {
      if (!isFree(r)) continue;
      for (const s of parseSkills(r.skills)) {
        const row = skillMap.get(s.name) ?? { name: s.name, n: 0, adv: 0 };
        row.n++;
        if (ADVANCED.has(s.level)) row.adv++;
        skillMap.set(s.name, row);
      }
    }
    const skills = [...skillMap.values()].sort((a, b) => b.n - a.n || b.adv - a.adv).slice(0, 8);

    // Practices and career levels
    const practicesAll = groupFree(resources, (r) => r.orgUnitL4 ?? "Unassigned").sort(
      (a, b) => b.available + b.coming - (a.available + a.coming) || b.available - a.available,
    );
    const levels = groupFree(resources, (r) => r.managementLevel ?? "Unknown")
      .map((row) => ({ ...row, ...levelParts(row.name) }))
      .sort((a, b) => a.order - b.order)
      .map((row) => ({ ...row, name: row.label }));

    // Business units (unscoped list); hidden when there are fewer than two
    const unitMap = new Map<string, Record<Bucket, number>>();
    for (const r of allResources ?? resources) {
      if (!r.orgUnitL3) continue;
      const row = unitMap.get(r.orgUnitL3) ?? { available: 0, coming: 0, not_available: 0 };
      row[r.bucket]++;
      unitMap.set(r.orgUnitL3, row);
    }
    const units = [...unitMap.entries()]
      .map(([name, c]) => ({ name, ...c, total: c.available + c.coming + c.not_available }))
      .sort((a, b) => b.total - a.total);

    return {
      total, counts, comingWithin4, farOut, weeks, noDate,
      months, rollTotal, rollConfirmed, skills,
      practices: practicesAll.slice(0, 8), morePractices: Math.max(0, practicesAll.length - 8),
      levels, units: units.length >= 2 ? units : null,
    };
  }, [resources, snapshotDate, allResources]);
}

/* ------------------------------------------------------------ primitives */

function Card({ title, sub, legend, className = "", children }: {
  title: string; sub?: string; legend?: { label: string; color: string }[]; className?: string; children: React.ReactNode;
}) {
  return (
    <section className={`min-w-0 rounded-[14px] border border-[#e8e8ee] bg-white p-6 ${className}`}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="m-0 text-base font-semibold">{title}</h2>
          {sub && <p className="mt-1 text-[13px] text-[#5e5e6b]">{sub}</p>}
        </div>
        {legend && <Legend items={legend} />}
      </div>
      {children}
    </section>
  );
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs text-[#44444f]">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

function StatTile({ label, value, sub, pctValue, color, note }: {
  label: string; value: string | number; sub: string; pctValue: number; color: string; note: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-[14px] border border-[#e8e8ee] bg-white p-5">
      <div className="flex items-center gap-2 text-[13px] font-medium text-[#5e5e6b]">
        <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: color }} />
        {label}
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-4xl font-bold leading-none tracking-tight">{value}</span>
        <span className="text-sm font-medium text-[#5e5e6b]">{sub}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-[3px] bg-[#efeff3]">
        <div className="h-full rounded-[3px]" style={{ width: `${pctValue}%`, background: color }} />
      </div>
      <div className="text-xs text-[#5e5e6b]">{note}</div>
    </div>
  );
}

type Segment = { value: number; color: string; name: string };

/** Vertical stacked columns. First segment sits on the baseline. */
function ColumnChart({ columns, height = 230, gap = 0, maxBarWidth = 34, bandFrom, bandTo }: {
  columns: { label: string; segments: Segment[] }[];
  height?: number; gap?: number; maxBarWidth?: number; bandFrom?: number; bandTo?: number;
}) {
  const max = Math.max(1, ...columns.map((c) => c.segments.reduce((s, x) => s + x.value, 0)));
  const plot = height - 28; // room for the total label
  return (
    <div>
      <div className="flex items-end border-b border-[#d6d6de]" style={{ height, gap }}>
        {columns.map((c, i) => {
          const total = c.segments.reduce((s, x) => s + x.value, 0);
          const shown = c.segments.filter((s) => s.value > 0);
          const inBand = bandFrom !== undefined && bandTo !== undefined && i >= bandFrom && i <= bandTo;
          return (
            <div
              key={c.label}
              title={`${c.label}: ${shown.map((s) => `${s.value} ${s.name.toLowerCase()}`).join(", ") || "0"}`}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1.5 px-1 [&_.bar]:hover:brightness-90"
              style={{ background: inBand ? "var(--chart-band)" : undefined }}
            >
              <span className="text-xs font-semibold">{total || ""}</span>
              <div className="flex w-full flex-col-reverse gap-[2px]" style={{ maxWidth: maxBarWidth }}>
                {shown.map((s, j) => (
                  <div
                    key={s.name}
                    className={`bar ${j === shown.length - 1 ? "rounded-t-[4px]" : ""}`}
                    style={{ height: (s.value / max) * plot, background: s.color }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex" style={{ gap }}>
        {columns.map((c) => (
          <span key={c.label} className="flex-1 text-center text-xs text-[#5e5e6b]">{c.label}</span>
        ))}
      </div>
    </div>
  );
}

/** Horizontal stacked bar list with a total at the end. */
function BarList({ rows, max, labelWidth = 190 }: {
  rows: { name: string; segments: Segment[] }[]; max: number; labelWidth?: number;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      {rows.map((r) => {
        const total = r.segments.reduce((s, x) => s + x.value, 0);
        const shown = r.segments.filter((s) => s.value > 0);
        return (
          <div
            key={r.name}
            title={`${r.name}: ${shown.map((s) => `${s.value} ${s.name.toLowerCase()}`).join(", ")}`}
            className="grid items-center gap-3 text-[13px]"
            style={{ gridTemplateColumns: `minmax(0, min(${labelWidth}px, 40%)) minmax(0,1fr) 28px` }}
          >
            <span className="truncate text-[#2b2b35]">{r.name}</span>
            <div className="flex h-4 gap-[2px]">
              {shown.map((s, j) => (
                <div
                  key={s.name}
                  className="hover:brightness-90"
                  style={{
                    width: `${(s.value / max) * 100}%`,
                    background: s.color,
                    borderRadius: shown.length === 1 ? 4 : j === 0 ? "4px 0 0 4px" : j === shown.length - 1 ? "0 4px 4px 0" : 0,
                  }}
                />
              ))}
            </div>
            <span className="text-right font-semibold">{total}</span>
          </div>
        );
      })}
    </div>
  );
}

const freeSegments = (r: Pair): Segment[] => [
  { value: r.available, color: COLOR.available, name: LABEL.available },
  { value: r.coming, color: COLOR.coming, name: LABEL.coming },
];

/* ----------------------------------------------------------------- page */

export default function InsightsCharts({ resources, snapshotDate, allResources }: {
  /** People in the current business-unit scope. */
  resources: Resource[];
  /** ISO date of the snapshot upload; roll-off months start here. */
  snapshotDate: string;
  /** Every person, ignoring the BU toggle; powers "Business units compared". */
  allResources?: Resource[];
}) {
  const d = useInsights(resources, snapshotDate, allResources);
  const bucketLegend = (["available", "coming", "not_available"] as Bucket[]).map((b) => ({ label: LABEL[b], color: COLOR[b] }));
  const freeLegend = bucketLegend.slice(0, 2);
  const accentLegend = (a: string, b: string) => [{ label: a, color: COLOR.accent }, { label: b, color: COLOR.accentSoft }];
  const lastMonth = d.months[d.months.length - 1];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Available now" value={d.counts.available} sub={`${pct(d.counts.available, d.total)}%`}
          pctValue={pct(d.counts.available, d.total)} color={COLOR.available} note="Staffable today" />
        <StatTile label="Coming available" value={d.counts.coming} sub={`${pct(d.counts.coming, d.total)}%`}
          pctValue={pct(d.counts.coming, d.total)} color={COLOR.coming}
          note={d.comingWithin4 === d.counts.coming ? "All within the next 4 weeks" : `${d.comingWithin4} within the next 4 weeks`} />
        <StatTile label="Not available" value={d.counts.not_available} sub={`${pct(d.counts.not_available, d.total)}%`}
          pctValue={pct(d.counts.not_available, d.total)} color={COLOR.not_available} note={`${d.farOut} are 13+ weeks out`} />
        <StatTile label="Roll-offs confirmed" value={`${pct(d.rollConfirmed, d.rollTotal)}%`} sub={`${d.rollConfirmed} of ${d.rollTotal}`}
          pctValue={pct(d.rollConfirmed, d.rollTotal)} color={COLOR.accent}
          note={`${d.months[0].label} – ${lastMonth.label}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="When people become staffable"
          sub={`${d.counts.available} available now · ${d.comingWithin4} more within 4 weeks`} legend={bucketLegend}>
          <ColumnChart
            bandFrom={1} bandTo={8}
            columns={d.weeks.map((w) => ({
              label: w.label,
              segments: (["available", "coming", "not_available"] as Bucket[]).map((b) => ({ value: w[b], color: COLOR[b], name: LABEL[b] })),
            }))}
          />
          <p className="mt-3 text-xs text-[#5e5e6b]">
            Weeks from upload. Shaded band = the 8-week “coming available” window.
            {d.noDate > 0 && ` ${d.noDate} ${d.noDate === 1 ? "person has" : "people have"} no staffable date and ${d.noDate === 1 ? "isn't" : "aren't"} shown.`}
          </p>
        </Card>

        {d.units && (
          <Card title="Business units compared" sub="Share of each unit by availability">
            <div className="flex flex-col gap-5">
              {d.units.map((u) => (
                <div key={u.name} className="flex flex-col gap-2">
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold">{u.name}</span>
                    <span className="text-[#5e5e6b]">{u.total} people</span>
                  </div>
                  <div className="flex h-7 gap-[2px] text-xs font-semibold">
                    {u.available > 0 && (
                      <div title={`Available: ${u.available}`} className="flex items-center rounded-l pl-2 text-white"
                        style={{ width: `${(u.available / u.total) * 100}%`, background: COLOR.available }}>{u.available}</div>
                    )}
                    {u.coming > 0 && (
                      <div title={`Coming: ${u.coming}`} className="flex items-center justify-center"
                        style={{ width: `${(u.coming / u.total) * 100}%`, background: COLOR.coming }}>{u.coming}</div>
                    )}
                    <div title={`Not available: ${u.not_available}`} className="flex flex-1 items-center justify-end rounded-r bg-[#dcdce3] pr-2 text-[#44444f]">
                      {u.not_available}
                    </div>
                  </div>
                  <div className="text-xs text-[#5e5e6b]">{pct(u.available + u.coming, u.total)}% free now or within 8 weeks</div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Project roll-offs by month" sub={`${d.rollConfirmed} of ${d.rollTotal} roll-offs confirmed (${pct(d.rollConfirmed, d.rollTotal)}%)`}
          legend={accentLegend("Confirmed", "Unconfirmed")}>
          <ColumnChart height={200} gap={16} maxBarWidth={44}
            columns={d.months.map((m) => ({
              label: m.label,
              segments: [
                { value: m.confirmed, color: COLOR.accent, name: "Confirmed" },
                { value: m.unconfirmed, color: COLOR.accentSoft, name: "Unconfirmed" },
              ],
            }))}
          />
        </Card>

        <Card title="Top skills on the bench" sub="Available + coming people holding each skill" legend={accentLegend("Advanced+", "Below")}>
          <BarList labelWidth={110} max={Math.max(1, ...d.skills.map((s) => s.n))}
            rows={d.skills.map((s) => ({
              name: s.name,
              segments: [
                { value: s.adv, color: COLOR.accent, name: "Advanced or above" },
                { value: s.n - s.adv, color: COLOR.accentSoft, name: "Below advanced" },
              ],
            }))}
          />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Top practices on the bench" sub="Available + coming, by practice" legend={freeLegend}>
          <BarList max={Math.max(1, ...d.practices.map((p) => p.available + p.coming))}
            rows={d.practices.map((p) => ({ name: p.name, segments: freeSegments(p) }))} />
          {d.morePractices > 0 && <p className="mt-3 text-xs text-[#5e5e6b]">+{d.morePractices} more practices</p>}
        </Card>

        <Card title="Bench by career level" sub="Available + coming, most senior first" legend={freeLegend}>
          <BarList max={Math.max(1, ...d.levels.map((l) => l.available + l.coming))}
            rows={d.levels.map((l) => ({ name: l.name, segments: freeSegments(l) }))} />
        </Card>
      </div>
    </div>
  );
}
