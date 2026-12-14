"use client";

import { useMemo } from "react";
import { formatLevelTitle, parseManagementLevel } from "@/lib/format";
import type { ResourceListDto } from "@/lib/resourceDto";

type Bucket = ResourceListDto["bucket"];

const SERIES: Record<Bucket, { label: string; color: string }> = {
  available: { label: "Available", color: "var(--acn-success)" },
  coming: { label: "Coming available", color: "var(--acn-warn)" },
  not_available: { label: "Not available", color: "#d4d4d8" },
};

const MAX_WEEK = 12;

interface ChartsProps {
  resources: ResourceListDto[];
}

export default function Charts({ resources }: ChartsProps) {
  const timeline = useMemo(() => buildTimeline(resources), [resources]);
  const practices = useMemo(() => buildPractices(resources), [resources]);
  const levels = useMemo(() => buildLevels(resources), [resources]);

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <ChartCard
        className="lg:col-span-2"
        title="When people become staffable"
        subtitle={timeline.headline}
        legend={["available", "coming", "not_available"]}
      >
        <Timeline bins={timeline.bins} />
        {timeline.undated > 0 && (
          <p className="mt-3 text-xs text-[color:var(--acn-muted)]">
            {timeline.undated} {timeline.undated === 1 ? "person has" : "people have"} no staffable date and{" "}
            {timeline.undated === 1 ? "isn't" : "aren't"} shown.
          </p>
        )}
      </ChartCard>

      <ChartCard
        title="Top practices on the bench"
        subtitle="Available and coming, by practice"
        legend={["available", "coming"]}
      >
        <BarList rows={practices.rows} empty="Nobody is available or coming right now." />
        {practices.more > 0 && (
          <p className="mt-3 text-xs text-[color:var(--acn-muted)]">
            +{practices.more} more {practices.more === 1 ? "practice" : "practices"}
          </p>
        )}
      </ChartCard>

      <ChartCard
        title="Bench by career level"
        subtitle="Available and coming, most senior first"
        legend={["available", "coming"]}
      >
        <BarList rows={levels} empty="No level data on the bench right now." />
      </ChartCard>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Timeline: stacked weekly columns                                    */
/* ------------------------------------------------------------------ */

interface Bin {
  key: string;
  label: string;
  title: string;
  counts: Record<Bucket, number>;
  total: number;
}

function Timeline({ bins }: { bins: Bin[] }) {
  const max = Math.max(1, ...bins.map((b) => b.total));
  const order: Bucket[] = ["not_available", "coming", "available"];

  return (
    <div>
      <div className="relative flex h-[200px] items-end gap-1 border-b border-[color:var(--acn-line)] sm:gap-2" role="list">
        {bins.map((bin, i) => {
          const align = i < 2 ? "left-0" : i > bins.length - 3 ? "right-0" : "left-1/2 -translate-x-1/2";
          const summary = `${bin.title}: ${bin.total} ${bin.total === 1 ? "person" : "people"}`;
          return (
            <div
              key={bin.key}
              role="listitem"
              tabIndex={0}
              aria-label={`${summary}. ${(["available", "coming", "not_available"] as Bucket[])
                .map((b) => `${SERIES[b].label} ${bin.counts[b]}`)
                .join(", ")}`}
              className="group relative flex h-full flex-1 flex-col items-center justify-end rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--acn-purple)]"
            >
              <span className="pointer-events-none absolute inset-x-0 bottom-0 top-0 rounded-md bg-[color:var(--acn-bg-2)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
              {bin.total > 0 && (
                <span className="relative mb-1 text-[11px] font-medium tabular-nums text-[color:var(--acn-ink-2)]">
                  {bin.total}
                </span>
              )}
              <div
                className="relative flex w-full max-w-6 flex-col gap-[2px] overflow-hidden rounded-t-[4px]"
                style={{ height: `${(bin.total / max) * 82}%` }}
              >
                {order.map((b) =>
                  bin.counts[b] > 0 ? (
                    <span
                      key={b}
                      className="block min-h-[2px] w-full"
                      style={{ flexGrow: bin.counts[b], flexBasis: 0, background: SERIES[b].color }}
                    />
                  ) : null,
                )}
              </div>
              <Tooltip className={`bottom-full mb-1 ${align}`} title={summary} counts={bin.counts} />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-1 sm:gap-2">
        {bins.map((bin) => (
          <span key={bin.key} className="flex-1 text-center text-[11px] tabular-nums text-[color:var(--acn-muted)]">
            {bin.label}
          </span>
        ))}
      </div>
      <p className="mt-1 text-center text-[11px] text-[color:var(--acn-muted)]">Weeks from today</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bar list: label, thin stacked bar, total at the tip                 */
/* ------------------------------------------------------------------ */

interface Row {
  key: string;
  label: string;
  prefix?: string;
  available: number;
  coming: number;
}

function BarList({ rows, empty }: { rows: Row[]; empty: string }) {
  if (rows.length === 0) {
    return <p className="py-10 text-center text-sm text-[color:var(--acn-muted)]">{empty}</p>;
  }
  const max = Math.max(1, ...rows.map((r) => r.available + r.coming));

  return (
    <ul className="space-y-1">
      {rows.map((r) => {
        const total = r.available + r.coming;
        const name = r.prefix ? `${r.prefix} ${r.label}` : r.label;
        return (
          <li
            key={r.key}
            tabIndex={0}
            aria-label={`${name}: ${total} on the bench, ${r.available} available, ${r.coming} coming`}
            className="group relative grid grid-cols-[minmax(0,42%)_1fr] items-center gap-3 rounded-md px-2 py-1.5 outline-none hover:bg-[color:var(--acn-bg-2)] focus-visible:ring-2 focus-visible:ring-[color:var(--acn-purple)] sm:grid-cols-[minmax(0,13rem)_1fr]"
          >
            <span className="truncate text-[13px] text-[color:var(--acn-ink-2)]" title={name}>
              {r.prefix && <span className="mr-1.5 tabular-nums text-[color:var(--acn-muted)]">{r.prefix}</span>}
              {r.label}
            </span>
            <span className="flex items-center gap-2">
              <span
                className="flex h-2.5 gap-[2px] overflow-hidden rounded-r-[4px]"
                style={{ width: `${(total / max) * 85}%` }}
              >
                {r.available > 0 && (
                  <span style={{ flexGrow: r.available, flexBasis: 0, background: SERIES.available.color }} />
                )}
                {r.coming > 0 && <span style={{ flexGrow: r.coming, flexBasis: 0, background: SERIES.coming.color }} />}
              </span>
              <span className="text-xs font-medium tabular-nums text-[color:var(--acn-ink)]">{total}</span>
            </span>
            <Tooltip
              className="bottom-full right-2 mb-1"
              title={name}
              counts={{ available: r.available, coming: r.coming, not_available: 0 }}
              hideZeroNotAvailable
            />
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Shared pieces                                                       */
/* ------------------------------------------------------------------ */

function Tooltip({
  className,
  title,
  counts,
  hideZeroNotAvailable = false,
}: {
  className: string;
  title: string;
  counts: Record<Bucket, number>;
  hideZeroNotAvailable?: boolean;
}) {
  const buckets: Bucket[] = hideZeroNotAvailable ? ["available", "coming"] : ["available", "coming", "not_available"];
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute z-10 hidden w-max min-w-[10rem] rounded-lg border border-[color:var(--acn-line)] bg-white px-3 py-2 text-xs shadow-[0_8px_24px_-8px_rgba(10,10,10,0.18)] group-hover:block group-focus-visible:block ${className}`}
    >
      <span className="mb-1 block font-semibold text-[color:var(--acn-ink)]">{title}</span>
      {buckets.map((b) => (
        <span key={b} className="flex items-center gap-2 py-0.5 text-[color:var(--acn-ink-2)]">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: SERIES[b].color }} />
          <span className="flex-1">{SERIES[b].label}</span>
          <span className="font-medium tabular-nums text-[color:var(--acn-ink)]">{counts[b]}</span>
        </span>
      ))}
    </span>
  );
}

function ChartCard({
  title,
  subtitle,
  legend,
  className = "",
  children,
}: {
  title: string;
  subtitle?: string;
  legend: Bucket[];
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`acn-card p-4 sm:p-5 ${className}`}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-[color:var(--acn-ink)]">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-[color:var(--acn-muted)]">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[color:var(--acn-ink-2)]">
          {legend.map((b) => (
            <span key={b} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: SERIES[b].color }} />
              {SERIES[b].label}
            </span>
          ))}
        </div>
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Data shaping                                                        */
/* ------------------------------------------------------------------ */

function emptyCounts(): Record<Bucket, number> {
  return { available: 0, coming: 0, not_available: 0 };
}

function buildTimeline(resources: ResourceListDto[]) {
  const bins: Bin[] = [
    { key: "now", label: "Now", title: "Staffable now", counts: emptyCounts(), total: 0 },
    ...Array.from({ length: MAX_WEEK }, (_, i) => ({
      key: `w${i + 1}`,
      label: String(i + 1),
      title: `In ${i + 1} ${i === 0 ? "week" : "weeks"}`,
      counts: emptyCounts(),
      total: 0,
    })),
    { key: "later", label: `${MAX_WEEK + 1}+`, title: `In ${MAX_WEEK + 1}+ weeks`, counts: emptyCounts(), total: 0 },
  ];

  let undated = 0;
  for (const r of resources) {
    let idx: number;
    if (r.weeksOut == null) {
      if (r.bucket !== "available") {
        undated++;
        continue;
      }
      idx = 0;
    } else {
      idx = r.weeksOut <= 0 ? 0 : Math.min(r.weeksOut, MAX_WEEK + 1);
    }
    bins[idx].counts[r.bucket]++;
    bins[idx].total++;
  }

  const availableNow = resources.filter((r) => r.bucket === "available").length;
  const soon = resources.filter((r) => r.bucket === "coming" && r.weeksOut != null && r.weeksOut <= 4).length;
  const headline = `${availableNow} available now, ${soon} more within 4 weeks`;

  return { bins, undated, headline };
}

function buildPractices(resources: ResourceListDto[]) {
  const counts = new Map<string, Row>();
  for (const r of resources) {
    if (r.bucket !== "available" && r.bucket !== "coming") continue;
    const name = r.orgUnitL4?.trim() || "Unknown practice";
    const cur = counts.get(name) ?? { key: name, label: name, available: 0, coming: 0 };
    cur[r.bucket]++;
    counts.set(name, cur);
  }
  const all = [...counts.values()].sort(
    (a, b) => b.available + b.coming - (a.available + a.coming) || b.available - a.available,
  );
  return { rows: all.slice(0, 8), more: Math.max(0, all.length - 8) };
}

/** Lower level number = more senior; levels without a number (Leadership) sit on top, unknown last. */
function buildLevels(resources: ResourceListDto[]): Row[] {
  const counts = new Map<string, Row & { order: number }>();
  for (const r of resources) {
    if (r.bucket !== "available" && r.bucket !== "coming") continue;
    const raw = r.managementLevel?.trim() ?? "";
    const { num, title } = parseManagementLevel(raw);
    const key = raw || "unknown";
    const cur = counts.get(key) ?? {
      key,
      label: raw ? formatLevelTitle(title) : "Unknown level",
      prefix: num != null ? `L${num}` : undefined,
      order: raw ? (num ?? -1) : 99,
      available: 0,
      coming: 0,
    };
    cur[r.bucket]++;
    counts.set(key, cur);
  }
  return [...counts.values()].sort((a, b) => a.order - b.order);
}
