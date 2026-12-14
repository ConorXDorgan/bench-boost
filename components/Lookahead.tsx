"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import EmptyState from "@/components/EmptyState";
import BucketCheckboxes from "@/components/BucketCheckboxes";
import BusinessUnitToggle, { useBusinessUnit } from "@/components/BusinessUnitToggle";
import ResourceDetailDialog from "@/components/ResourceDetailDialog";
import { BUCKETS, fmtShortDate, formatLevelTitle, parseManagementLevel, type BucketFilter } from "@/lib/format";
import type { ResourceListDto, SnapshotDto } from "@/lib/resourceDto";

type Bucket = ResourceListDto["bucket"];
type GroupBy = "practice" | "level" | "none";

const DAY = 86_400_000;
const LEAD_DAYS = 7;
const NAME_COL = "w-44 sm:w-64";
const STAFF_COL = "w-24 sm:w-28";

const BUCKET_COLOR: Record<Bucket, string> = {
  available: "var(--acn-success)",
  coming: "var(--acn-warn)",
  not_available: "#a1a1aa",
};

interface Props {
  snapshot: SnapshotDto;
  isAdmin: boolean;
}

function startOfUtcDay(t: number) {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function parseIso(iso: string | null): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : startOfUtcDay(t);
}

/** When the person can be staffed: today if available now, else their first staffable date. */
function staffableAt(r: ResourceListDto, today: number): number | null {
  if (r.bucket === "available") return today;
  return parseIso(r.firstStaffableDate);
}

function levelLabel(raw: string | null): { order: number; text: string } {
  if (!raw) return { order: 99, text: "Unknown level" };
  const { num, title } = parseManagementLevel(raw);
  return { order: num ?? -1, text: num != null ? `L${num} ${formatLevelTitle(title)}` : formatLevelTitle(title) };
}

export default function Lookahead({ snapshot, isAdmin }: Props) {
  const { businessUnits, businessUnit, setBusinessUnit, resources } = useBusinessUnit(snapshot.resources);
  const [today] = useState(() => startOfUtcDay(Date.now()));
  const [weeks, setWeeks] = useState<12 | 26>(12);
  const [groupBy, setGroupBy] = useState<GroupBy>("practice");
  const [query, setQuery] = useState("");
  const [bucketFilter, setBucketFilter] = useState<BucketFilter>([...BUCKETS]);
  const [selected, setSelected] = useState<ResourceListDto | null>(null);
  const deferredQuery = useDeferredValue(query);

  const start = today - LEAD_DAYS * DAY;
  const end = today + weeks * 7 * DAY;
  const x = (t: number) => ((Math.min(Math.max(t, start), end) - start) / (end - start)) * 100;

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return resources.filter(
      (r) =>
        bucketFilter.includes(r.bucket) &&
        (!q || r.fullName.toLowerCase().includes(q) || r.eid.toLowerCase().includes(q)),
    );
  }, [resources, bucketFilter, deferredQuery]);

  const groups = useMemo(() => {
    const keyOf = (r: ResourceListDto) =>
      groupBy === "practice"
        ? r.orgUnitL4?.trim() || "Unknown practice"
        : groupBy === "level"
          ? levelLabel(r.managementLevel).text
          : "Everyone";
    const map = new Map<string, ResourceListDto[]>();
    for (const r of filtered) {
      const k = keyOf(r);
      const list = map.get(k);
      if (list) list.push(r);
      else map.set(k, [r]);
    }
    const when = (r: ResourceListDto) => staffableAt(r, today) ?? Number.MAX_SAFE_INTEGER;
    for (const rows of map.values()) {
      rows.sort((a, b) => when(a) - when(b) || a.fullName.localeCompare(b.fullName));
    }
    const entries = [...map.entries()];
    if (groupBy === "level") {
      entries.sort((a, b) => levelLabel(a[1][0].managementLevel).order - levelLabel(b[1][0].managementLevel).order);
    } else {
      entries.sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    }
    return entries;
  }, [filtered, groupBy, today]);

  const ticks = useMemo(() => {
    const out: Array<{ t: number; day: string; month: string | null }> = [];
    const dow = new Date(start).getUTCDay();
    let t = start + ((8 - dow) % 7) * DAY;
    let lastMonth = -1;
    while (t <= end) {
      const d = new Date(t);
      const m = d.getUTCMonth();
      out.push({
        t,
        day: String(d.getUTCDate()),
        month: m !== lastMonth ? d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) : null,
      });
      lastMonth = m;
      t += 7 * DAY;
    }
    return out;
  }, [start, end]);

  const inWindow = filtered.filter((r) => {
    const s = staffableAt(r, today);
    return s != null && s <= end;
  }).length;

  return (
    <div className="min-h-screen">
      <main className="mx-auto max-w-[88rem] px-4 py-6 sm:px-6 lg:py-8">
        <PageHeader
          eyebrow="Look-ahead"
          title="Who's free, and when"
          description="Each row is a person. The bar is their current project; the diamond is when they become staffable."
        />
        {businessUnits.length > 1 && (
          <div className="mt-6">
            <BusinessUnitToggle businessUnits={businessUnits} value={businessUnit} onChange={setBusinessUnit} />
          </div>
        )}

        <div className="acn-card mt-5 flex flex-wrap items-center gap-3 p-3">
          <label className="relative min-w-[12rem] flex-1 sm:max-w-xs">
            <span className="sr-only">Search by name</span>
            <Search
              size={15}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--acn-muted)]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name..."
              className="acn-input h-9 w-full pl-9 pr-8"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[color:var(--acn-muted)] hover:text-[color:var(--acn-ink)]"
              >
                <X size={14} />
              </button>
            )}
          </label>
          <BucketCheckboxes selected={bucketFilter} onChange={setBucketFilter} size="sm" />
          <div className="flex flex-wrap items-center gap-3 lg:ml-auto">
            <Segmented
              label="Horizon"
              value={String(weeks)}
              options={[
                { value: "12", label: "12 weeks" },
                { value: "26", label: "26 weeks" },
              ]}
              onChange={(v) => setWeeks(v === "26" ? 26 : 12)}
            />
            <Segmented
              label="Group by"
              value={groupBy}
              options={[
                { value: "practice", label: "Practice" },
                { value: "level", label: "Level" },
                { value: "none", label: "None" },
              ]}
              onChange={(v) => setGroupBy(v as GroupBy)}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-[color:var(--acn-ink-2)]">
          <p>
            <span className="font-semibold text-[color:var(--acn-ink)]">{filtered.length}</span> people ·{" "}
            <span className="font-semibold text-[color:var(--acn-ink)]">{inWindow}</span> staffable within {weeks} weeks
          </p>
          <Legend />
        </div>

        {filtered.length === 0 ? (
          <div className="acn-card mt-3">
            <EmptyState title="No matching people" hint="Try another name or tick more availability options." />
          </div>
        ) : (
          <div className="acn-card mt-3 overflow-hidden">
            <div className="max-h-[calc(100dvh-14rem)] overflow-auto">
              <div className="min-w-[860px]" role="table" aria-label={`${weeks}-week look-ahead`}>
                <div
                  role="row"
                  className="sticky top-0 z-20 flex border-b border-[color:var(--acn-line)] bg-white"
                >
                  <div
                    role="columnheader"
                    className={`${NAME_COL} sticky left-0 z-10 flex shrink-0 items-end border-r border-[color:var(--acn-line)] bg-white px-4 pb-2`}
                  >
                    <span className="acn-eyebrow">Person</span>
                  </div>
                  <div role="columnheader" className="relative h-12 flex-1">
                    <span className="sr-only">Timeline</span>
                    {ticks.filter((t) => x(t.t) < 97).map((t) => (
                      <div
                        key={t.t}
                        aria-hidden="true"
                        className="absolute bottom-0 top-0 border-l border-[color:var(--acn-line)]"
                        style={{ left: `${x(t.t)}%` }}
                      >
                        {t.month && (
                          <span className="absolute left-1.5 top-1.5 text-[11px] font-semibold text-[color:var(--acn-ink)]">
                            {t.month}
                          </span>
                        )}
                        <span className="absolute bottom-1.5 left-1.5 text-[11px] tabular-nums text-[color:var(--acn-muted)]">
                          {t.day}
                        </span>
                      </div>
                    ))}
                    <div
                      aria-hidden="true"
                      className="absolute bottom-0 top-0 border-l-2 border-[color:var(--acn-purple)]"
                      style={{ left: `${x(today)}%` }}
                    >
                      <span className="absolute -left-px top-1 -translate-x-1/2 rounded bg-[color:var(--acn-purple)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                        Today
                      </span>
                    </div>
                  </div>
                  <div
                    role="columnheader"
                    className={`${STAFF_COL} flex shrink-0 items-end justify-end border-l border-[color:var(--acn-line)] px-4 pb-2`}
                  >
                    <span className="acn-eyebrow">Staffable</span>
                  </div>
                </div>

                <div className="relative">
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex">
                    <div className={`${NAME_COL} shrink-0`} />
                    <div className="relative flex-1">
                      {ticks.map((t) => (
                        <div
                          key={t.t}
                          className="absolute bottom-0 top-0 border-l border-[color:var(--acn-line)] opacity-70"
                          style={{ left: `${x(t.t)}%` }}
                        />
                      ))}
                      <div
                        className="absolute bottom-0 top-0 z-[2] border-l-2 border-[color:var(--acn-purple)]"
                        style={{ left: `${x(today)}%` }}
                      />
                    </div>
                    <div className={`${STAFF_COL} shrink-0`} />
                  </div>

                  {groups.map(([group, rows]) => (
                    <div key={group} role="rowgroup">
                      {groupBy !== "none" && (
                        <div role="row" className="relative flex border-b border-[color:var(--acn-line)] bg-[color:var(--acn-bg-2)]/80">
                          <div
                            role="rowheader"
                            className={`${NAME_COL} sticky left-0 z-10 shrink-0 bg-[color:var(--acn-bg-2)] px-4 py-1.5`}
                          >
                            <span className="text-xs font-semibold text-[color:var(--acn-ink)]">{group}</span>
                            <span className="ml-2 text-xs tabular-nums text-[color:var(--acn-muted)]">{rows.length}</span>
                          </div>
                        </div>
                      )}
                      {rows.map((r) => (
                        <Row key={r.id} r={r} x={x} start={start} end={end} today={today} onOpen={() => setSelected(r)} />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <ResourceDetailDialog resource={selected} onClose={() => setSelected(null)} showNotes={isAdmin} />
    </div>
  );
}

function Row({
  r,
  x,
  start,
  end,
  today,
  onOpen,
}: {
  r: ResourceListDto;
  x: (t: number) => number;
  start: number;
  end: number;
  today: number;
  onOpen: () => void;
}) {
  const ps = parseIso(r.currentProjectStart);
  const pe = parseIso(r.currentProjectEnd);
  const hasProject = !!r.currentProject && (pe == null || pe >= start) && (ps == null || ps <= end);
  const left = x(ps ?? start);
  const right = x((pe ?? end) + DAY);
  const clippedLeft = ps == null || ps < start;
  const clippedRight = pe == null || pe + DAY > end;
  const partial = r.allocationPct != null && r.allocationPct < 100;
  const rolloff = r.rollOffConfirmed?.trim().toUpperCase() === "Y";

  const fs = staffableAt(r, today);
  const fsInWindow = fs != null && fs <= end;
  const level = levelLabel(r.managementLevel);

  let when = "No date";
  if (r.bucket === "available") when = "Now";
  else if (r.weeksOut != null) when = r.weeksOut <= 0 ? "Now" : `in ${r.weeksOut} wk${r.weeksOut === 1 ? "" : "s"}`;

  const projectText = r.currentProject
    ? `${r.currentProject}${r.allocationPct != null ? ` (${r.allocationPct}%)` : ""}, ${fmtShortDate(r.currentProjectStart)} to ${fmtShortDate(r.currentProjectEnd)}${rolloff ? ", roll-off confirmed" : ""}`
    : "No current project";

  return (
    <div
      role="row"
      className="group relative flex border-b border-[color:var(--acn-line)] last:border-b-0 hover:bg-[color:var(--acn-purple-50)]/40"
    >
      <div
        role="rowheader"
        className={`${NAME_COL} sticky left-0 z-10 shrink-0 border-r border-[color:var(--acn-line)] bg-white px-4 py-2 group-hover:bg-[#fbf8ff]`}
      >
        <button
          type="button"
          onClick={onOpen}
          className="block max-w-full truncate text-left text-[13px] font-medium text-[color:var(--acn-ink)] hover:text-[color:var(--acn-purple-700)] hover:underline"
        >
          {r.fullName}
        </button>
        <div className="truncate text-[11px] text-[color:var(--acn-muted)]">
          {level.text}
          {r.metroCity ? ` · ${r.metroCity}` : ""}
        </div>
      </div>

      <div role="cell" className="relative min-h-[46px] flex-1" aria-label={projectText}>
        {hasProject && (
          <div
            className={`absolute top-1/2 h-2.5 -translate-y-1/2 ${clippedLeft ? "" : "rounded-l-full"} ${clippedRight ? "" : "rounded-r-full"}`}
            style={{
              left: `${left}%`,
              width: `${Math.max(right - left, 0.5)}%`,
              background: "#c4c4cc",
              opacity: partial ? 0.55 : 1,
            }}
          />
        )}
        {hasProject && rolloff && pe != null && pe >= start && pe <= end && (
          <div aria-hidden="true" className="absolute top-1.5 z-[3] h-[calc(50%-10px)]" style={{ left: `${x(pe + DAY)}%` }}>
            <div className="h-full w-px bg-[color:var(--acn-ink)]" />
            <div className="absolute left-px top-0 h-0 w-0 border-y-[4px] border-l-[7px] border-y-transparent border-l-[color:var(--acn-ink)]" />
          </div>
        )}
        {fsInWindow && (
          <div
            aria-hidden="true"
            className="absolute top-1/2 z-[3] h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] ring-2 ring-white"
            style={{ left: `${x(fs!)}%`, background: BUCKET_COLOR[r.bucket] }}
          />
        )}
        <div className="pointer-events-none absolute left-1/2 top-full z-30 mt-1 hidden w-max max-w-xs -translate-x-1/2 rounded-lg border border-[color:var(--acn-line)] bg-white px-3 py-2 text-xs shadow-[0_8px_24px_-8px_rgba(10,10,10,0.18)] group-hover:block">
          <span className="block font-semibold text-[color:var(--acn-ink)]">{r.fullName}</span>
          <span className="mt-0.5 block text-[color:var(--acn-ink-2)]">{projectText}</span>
          <span className="mt-0.5 block text-[color:var(--acn-ink-2)]">
            First staffable {fmtShortDate(r.firstStaffableDate)} ({when})
          </span>
        </div>
      </div>

      <div
        role="cell"
        className={`${STAFF_COL} shrink-0 border-l border-[color:var(--acn-line)] px-4 py-2 text-right`}
      >
        <div className="text-[12px] tabular-nums text-[color:var(--acn-ink)]">
          {r.bucket === "available" ? "Now" : fmtShortDate(r.firstStaffableDate)}
        </div>
        <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[11px] text-[color:var(--acn-muted)]">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ background: BUCKET_COLOR[r.bucket] }} />
          {r.bucket === "available" ? "Available" : when}
        </div>
      </div>
    </div>
  );
}

function Segmented({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[color:var(--acn-muted)]">{label}</span>
      <div role="radiogroup" aria-label={label} className="acn-segment">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            onClick={() => onChange(o.value)}
            className="acn-segment-item h-7 text-xs"
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[color:var(--acn-ink-2)]">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2 w-5 rounded-full bg-[#c4c4cc]" />
        Current project
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2 w-5 rounded-full bg-[#c4c4cc] opacity-55" />
        Part-allocated
      </span>
      {(["available", "coming", "not_available"] as Bucket[]).map((b) => (
        <span key={b} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rotate-45 rounded-[2px]" style={{ background: BUCKET_COLOR[b] }} />
          {b === "available" ? "Staffable (available)" : b === "coming" ? "Staffable (coming)" : "Staffable (not available)"}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="relative inline-block h-3 w-2">
          <span className="absolute left-0 h-full w-px bg-[color:var(--acn-ink)]" />
          <span className="absolute left-px top-0 h-0 w-0 border-y-[3px] border-l-[6px] border-y-transparent border-l-[color:var(--acn-ink)]" />
        </span>
        Roll-off confirmed
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-3 w-0 border-l-2 border-[color:var(--acn-purple)]" />
        Today
      </span>
    </div>
  );
}
