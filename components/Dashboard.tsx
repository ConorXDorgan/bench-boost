"use client";

import { useDeferredValue, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, BarChart3, ChevronDown, Download, Search, StickyNote, X } from "lucide-react";
import type { NoteDto, ResourceListDto, SnapshotDto } from "@/lib/resourceDto";
import {
  BUCKET_DOT,
  BUCKET_LABEL,
  BUCKETS,
  type BucketFilter,
  fmtDate,
  fmtShortDate,
  fmtText,
  formatAvailableCategory,
  formatLevelTitle,
  formatStatus,
  parseManagementLevel,
  toggleBucket,
} from "@/lib/format";
import { SKILL_LEVEL_PILL, NEUTRAL_PILL, parseSkillString, sortSkillsByLevel } from "@/lib/skills";
import UploadButton from "@/components/UploadButton";
import Avatar from "@/components/Avatar";
import MultiSelect from "@/components/MultiSelect";
import BucketCheckboxes from "@/components/BucketCheckboxes";
import BusinessUnitToggle, { useBusinessUnit } from "@/components/BusinessUnitToggle";
import ResourceDetailDialog from "@/components/ResourceDetailDialog";
import PageHeader from "@/components/PageHeader";
import StatusPill from "@/components/StatusPill";
import LevelPill from "@/components/LevelPill";
import EmptyState from "@/components/EmptyState";

const InsightsCharts = dynamic(() => import("@/components/InsightsCharts"), {
  ssr: false,
  loading: () => <ChartsSkeleton />,
});

function ChartsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="acn-skeleton h-[124px] rounded-[14px]" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="acn-skeleton h-[340px] rounded-[14px] lg:col-span-2" />
        <div className="acn-skeleton h-[340px] rounded-[14px]" />
      </div>
    </div>
  );
}

/** Columns that collapse on narrower desktops so the table stays readable. */
const COL_CLASS: Record<string, string> = {
  jobFamily: "hidden xl:table-cell",
  currentProjectEnd: "hidden xl:table-cell",
  location: "hidden 2xl:table-cell",
};

const STAT_BAR: Record<ResourceListDto["bucket"], string> = {
  available: "bg-[color:var(--acn-success)]",
  coming: "bg-[color:var(--acn-warn)]",
  not_available: "bg-[color:var(--acn-neutral)]",
};

const STAT_SHORT: Record<ResourceListDto["bucket"], string> = {
  available: "Available",
  coming: "Coming",
  not_available: "Not avail.",
};

interface Props {
  snapshot: SnapshotDto;
  isAdmin: boolean;
  latestNotes: Record<string, NoteDto>;
}

export default function Dashboard({ snapshot, isAdmin, latestNotes }: Props) {
  const { businessUnits, businessUnit, setBusinessUnit, resources } = useBusinessUnit(
    snapshot.resources,
  );
  const [bucketFilter, setBucketFilter] = useState<BucketFilter>([...BUCKETS]);
  const [levelFilter, setLevelFilter] = useState<string>("all");
  const [jobFamilyFilter, setJobFamilyFilter] = useState<string[]>([]);
  const [orgUnitFilter, setOrgUnitFilter] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ResourceListDto | null>(null);
  const [showCharts, setShowCharts] = useState(false);
  const [noteOverrides, setNoteOverrides] = useState<Record<string, NoteDto | null>>({});
  const [sorting, setSorting] = useState<SortingState>([
    { id: "bucket", desc: false },
    { id: "fullName", desc: false },
  ]);

  const notesByEid = useMemo<Record<string, NoteDto | null>>(
    () => ({ ...latestNotes, ...noteOverrides }),
    [latestNotes, noteOverrides],
  );

  const deferredSearch = useDeferredValue(search);
  const deferredBucket = useDeferredValue(bucketFilter);
  const deferredLevel = useDeferredValue(levelFilter);

  const allCounts = useMemo(() => {
    return resources.reduce(
      (acc, r) => {
        acc[r.bucket]++;
        return acc;
      },
      { available: 0, coming: 0, not_available: 0 } as Record<ResourceListDto["bucket"], number>,
    );
  }, [resources]);

  const total = resources.length;

  const jobFamilyOptions = useMemo(
    () => uniqueSorted(resources.map((r) => r.jobFamily)),
    [resources],
  );
  const orgUnitOptions = useMemo(
    () => uniqueSorted(resources.map((r) => r.orgUnitL4)),
    [resources],
  );

  /**
   * Resources that satisfy every filter EXCEPT career level. The level chips
   * count against this, so picking a level doesn't zero out the others.
   */
  const filteredIgnoringLevel = useMemo(() => {
    const needle = deferredSearch.trim().toLowerCase();
    return resources.filter((r) => {
      if (!deferredBucket.includes(r.bucket)) return false;
      if (jobFamilyFilter.length > 0 && !jobFamilyFilter.includes(r.jobFamily ?? "")) return false;
      if (orgUnitFilter.length > 0 && !orgUnitFilter.includes(r.orgUnitL4 ?? "")) return false;
      if (needle && !r.fullName.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [resources, deferredBucket, jobFamilyFilter, orgUnitFilter, deferredSearch]);

  /**
   * Distinct management levels in the snapshot with their current counts.
   * Options come from the full snapshot so chips stay put when a filter
   * narrows a level to zero.
   */
  const levelOptions = useMemo(() => {
    const order: Array<{ raw: string; num: number | null; title: string; displayTitle: string }> = [];
    const seen = new Set<string>();
    for (const r of resources) {
      const raw = r.managementLevel?.trim();
      if (!raw || seen.has(raw)) continue;
      seen.add(raw);
      const { num, title } = parseManagementLevel(raw);
      order.push({ raw, num, title, displayTitle: formatLevelTitle(title) });
    }

    const counts = new Map<string, number>();
    for (const r of filteredIgnoringLevel) {
      const raw = r.managementLevel?.trim();
      if (!raw) continue;
      counts.set(raw, (counts.get(raw) ?? 0) + 1);
    }

    return order
      .map((o) => ({ ...o, count: counts.get(o.raw) ?? 0 }))
      .sort((a, b) => {
        if (a.num == null && b.num != null) return -1;
        if (a.num != null && b.num == null) return 1;
        if (a.num != null && b.num != null) return a.num - b.num;
        return a.displayTitle.localeCompare(b.displayTitle);
      });
  }, [resources, filteredIgnoringLevel]);

  const filtered = useMemo(() => {
    if (deferredLevel === "all") return filteredIgnoringLevel;
    return filteredIgnoringLevel.filter((r) => r.managementLevel === deferredLevel);
  }, [filteredIgnoringLevel, deferredLevel]);

  const allBuckets = bucketFilter.length === BUCKETS.length;
  const activeFilterCount =
    (allBuckets ? 0 : 1) +
    (levelFilter !== "all" ? 1 : 0) +
    (jobFamilyFilter.length > 0 ? 1 : 0) +
    (orgUnitFilter.length > 0 ? 1 : 0) +
    (search.trim().length > 0 ? 1 : 0);

  const clearAllFilters = () => {
    setBucketFilter([...BUCKETS]);
    setLevelFilter("all");
    setJobFamilyFilter([]);
    setOrgUnitFilter([]);
    setSearch("");
  };

  const columns = useMemo<ColumnDef<ResourceListDto>[]>(
    () => [
      {
        accessorKey: "fullName",
        header: "Name",
        cell: ({ row }) => (
          // A real button so rows are reachable by keyboard; the click bubbles to the row.
          <button
            type="button"
            className="-my-1 flex items-center gap-2.5 rounded-md py-1 pr-2 text-left"
          >
            <Avatar name={row.original.fullName} />
            <span className="min-w-0">
              <span className="block truncate font-medium text-[color:var(--acn-ink)] group-hover:text-[color:var(--acn-purple-700)]">
                {row.original.fullName}
              </span>
              <span className="block truncate text-xs text-[color:var(--acn-muted)]">
                {row.original.eid}
              </span>
            </span>
          </button>
        ),
      },
      {
        accessorKey: "managementLevel",
        header: "Level",
        cell: ({ row }) => <LevelPill raw={row.original.managementLevel} />,
        sortingFn: (a, b) => {
          const an = parseManagementLevel(a.original.managementLevel).num ?? 99;
          const bn = parseManagementLevel(b.original.managementLevel).num ?? 99;
          return an - bn;
        },
      },
      {
        accessorKey: "orgUnitL4",
        header: "Practice",
        cell: ({ row }) => <span>{fmtText(row.original.orgUnitL4)}</span>,
      },
      {
        accessorKey: "jobFamily",
        header: "Job Family",
        cell: ({ row }) => (
          <span className="line-clamp-2 max-w-48">{fmtText(row.original.jobFamily)}</span>
        ),
      },
      {
        accessorKey: "location",
        header: "Location",
        cell: ({ row }) => (
          <span className="whitespace-nowrap" title={row.original.location ?? undefined}>
            {shortLocation(row.original.location)}
          </span>
        ),
      },
      {
        accessorKey: "bucket",
        header: "Status",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <StatusPill
              bucket={r.bucket}
              unknown={r.unknown}
              label={formatStatus({ staffableStatus: r.staffableStatus, bucket: r.bucket })}
            />
          );
        },
        sortingFn: (a, b) => {
          const order = { available: 0, coming: 1, not_available: 2 } as const;
          return order[a.original.bucket] - order[b.original.bucket];
        },
      },
      {
        id: "available",
        header: "Available",
        accessorFn: (r) => formatAvailableCategory(r.firstStaffableCategory),
        cell: ({ row }) => (
          <span className="block max-w-36 leading-5" title={row.original.firstStaffableCategory ?? undefined}>
            {shortCategory(row.original.firstStaffableCategory)}
          </span>
        ),
        sortingFn: (a, b) => {
          const aw = a.original.weeksOut ?? Infinity;
          const bw = b.original.weeksOut ?? Infinity;
          return aw - bw;
        },
      },
      {
        accessorKey: "currentProjectEnd",
        header: "Available Date",
        cell: ({ row }) => (
          <span className="whitespace-nowrap tabular-nums">
            {fmtShortDate(row.original.currentProjectEnd)}
          </span>
        ),
        sortingFn: (a, b) => {
          const aDate = a.original.currentProjectEnd
            ? new Date(a.original.currentProjectEnd).getTime()
            : Infinity;
          const bDate = b.original.currentProjectEnd
            ? new Date(b.original.currentProjectEnd).getTime()
            : Infinity;
          return aDate - bDate;
        },
      },
      {
        id: "keySkills",
        header: "Key Skills",
        enableSorting: false,
        cell: ({ row }) => <KeySkillsCell raw={row.original.skills} />,
      },
      ...(isAdmin
        ? [
            {
              id: "latestNote",
              header: "Latest Note",
              enableSorting: false,
              cell: ({ row }) => <LatestNoteCell note={notesByEid[row.original.eid] ?? null} />,
            } satisfies ColumnDef<ResourceListDto>,
          ]
        : []),
    ],
    [isAdmin, notesByEid],
  );

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="min-h-screen">
      <main className="mx-auto max-w-[88rem] px-4 py-6 sm:px-6 lg:py-8">
        {/* ---------- Header ---------- */}
        <PageHeader
          eyebrow={
            <>
              Resource availability
              <span className="mx-1.5 text-[color:var(--acn-line-strong)]">/</span>
              Snapshot {fmtShortDate(snapshot.snapshotDate)}
            </>
          }
          title="Who's on the bench"
          description="Click a count to filter by availability. Click a person for their full profile."
          actions={
            <>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(filtered, snapshot.snapshotDate, isAdmin ? notesByEid : null)
                }
                className="acn-btn acn-btn-secondary"
              >
                <Download size={15} aria-hidden="true" />
                Export CSV
              </button>
              {isAdmin && <UploadButton />}
            </>
          }
        />

        {businessUnits.length > 1 && (
          <div className="mt-6">
            <BusinessUnitToggle
              businessUnits={businessUnits}
              value={businessUnit}
              onChange={setBusinessUnit}
            />
          </div>
        )}

        {/* ---------- Stat strip ---------- */}
        <section aria-label="Availability summary" className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
          {BUCKETS.map((b) => {
            const included = bucketFilter.includes(b);
            const active = !allBuckets && included;
            const count = allCounts[b];
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            return (
              <button
                key={b}
                type="button"
                onClick={() => setBucketFilter(allBuckets ? [b] : toggleBucket(bucketFilter, b))}
                aria-pressed={active}
                title={
                  allBuckets
                    ? `Show only ${BUCKET_LABEL[b]}`
                    : included
                      ? `Hide ${BUCKET_LABEL[b]}`
                      : `Show ${BUCKET_LABEL[b]}`
                }
                className={`acn-card group relative overflow-hidden p-3 text-left transition sm:p-4 ${
                  active
                    ? "border-[color:var(--acn-purple)] ring-1 ring-[color:var(--acn-purple)]"
                    : "hover:border-[color:var(--acn-line-strong)] hover:shadow-[var(--acn-shadow-md)]"
                } ${allBuckets || included ? "" : "opacity-50"}`}
              >
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--acn-muted)] sm:text-xs">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${BUCKET_DOT[b]}`} aria-hidden="true" />
                  <span className="truncate sm:hidden">{STAT_SHORT[b]}</span>
                  <span className="hidden truncate sm:inline">{BUCKET_LABEL[b]}</span>
                </span>
                <span className="mt-1.5 flex items-baseline gap-2 sm:mt-2">
                  <span
                    key={count}
                    className="acn-fade-up text-2xl font-semibold tracking-tight tabular-nums text-[color:var(--acn-ink)] sm:text-3xl"
                  >
                    {count}
                  </span>
                  <span className="text-xs tabular-nums text-[color:var(--acn-muted)] sm:text-sm">{pct}%</span>
                </span>
                <span className="mt-2.5 block h-1 w-full overflow-hidden rounded-full bg-[color:var(--acn-bg-2)]">
                  <span
                    className={`block h-full rounded-full transition-all duration-500 ${STAT_BAR[b]}`}
                    style={{ width: `${pct}%` }}
                  />
                </span>
              </button>
            );
          })}
        </section>

        {/* ---------- Filters ---------- */}
        <section aria-label="Filters" className="acn-card mt-4">
          <div className="flex flex-wrap items-center gap-2 p-3">
            <div className="relative w-full sm:w-64">
              <Search
                size={15}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--acn-faint)]"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name…"
                aria-label="Search by name"
                className="acn-input pl-9"
              />
            </div>
            <MultiSelect
              label="Job Family"
              options={jobFamilyOptions}
              selected={jobFamilyFilter}
              onChange={setJobFamilyFilter}
            />
            <MultiSelect
              label="Practice"
              options={orgUnitOptions}
              selected={orgUnitFilter}
              onChange={setOrgUnitFilter}
            />
            <span className="mx-1 hidden h-5 w-px bg-[color:var(--acn-line)] lg:block" aria-hidden="true" />
            {/* On phones the stat strip above is the availability filter. */}
            <div className="hidden sm:block">
              <BucketCheckboxes selected={bucketFilter} onChange={setBucketFilter} />
            </div>
          </div>

          <div className="flex items-center gap-3 border-t border-[color:var(--acn-line)] px-3 py-2.5">
            <span className="acn-eyebrow shrink-0">Level</span>
            <div className="-my-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-1">
              <LevelFilterChip
                label="All"
                count={filteredIgnoringLevel.length}
                active={levelFilter === "all"}
                onClick={() => setLevelFilter("all")}
              />
              {levelOptions.map((o) => (
                <LevelFilterChip
                  key={o.raw}
                  label={o.displayTitle}
                  title={o.raw}
                  count={o.count}
                  active={levelFilter === o.raw}
                  onClick={() => setLevelFilter((current) => (current === o.raw ? "all" : o.raw))}
                />
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Results toolbar ---------- */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-[color:var(--acn-muted)]" aria-live="polite">
            Showing <span className="font-semibold text-[color:var(--acn-ink)]">{filtered.length}</span> of{" "}
            <span className="font-semibold text-[color:var(--acn-ink)]">{total}</span> people
            {activeFilterCount > 0 && (
              <>
                <span className="mx-2 text-[color:var(--acn-line-strong)]">·</span>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex items-center gap-1 font-medium text-[color:var(--acn-purple)] hover:underline"
                >
                  Clear {activeFilterCount} filter{activeFilterCount === 1 ? "" : "s"}
                  <X size={13} aria-hidden="true" />
                </button>
              </>
            )}
          </p>
          <button
            type="button"
            onClick={() => setShowCharts((s) => !s)}
            aria-expanded={showCharts}
            aria-controls="bench-insights"
            className="acn-btn acn-btn-ghost acn-btn-sm"
          >
            <BarChart3 size={15} aria-hidden="true" className="text-[color:var(--acn-purple)]" />
            {showCharts ? "Hide insights" : "Show insights"}
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={`transition-transform ${showCharts ? "rotate-180" : ""}`}
            />
          </button>
        </div>

        {showCharts && (
          <section id="bench-insights" aria-label="Insights" className="mt-3">
            <InsightsCharts
              resources={resources}
              allResources={snapshot.resources}
              snapshotDate={snapshot.snapshotDate}
            />
          </section>
        )}

        {/* ---------- Desktop table ---------- */}
        <div className="acn-card mt-3 hidden overflow-hidden lg:block">
          <div className="max-h-[calc(100dvh-var(--acn-nav-h)-2rem)] overflow-auto">
            <table className="acn-table">
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((h) => {
                      const sort = h.column.getIsSorted();
                      const canSort = h.column.getCanSort();
                      const label = flexRender(h.column.columnDef.header, h.getContext());
                      return (
                        <th
                          key={h.id}
                          aria-sort={sort === "asc" ? "ascending" : sort === "desc" ? "descending" : undefined}
                          className={COL_CLASS[h.column.id] ?? ""}
                        >
                          {canSort ? (
                            <button
                              type="button"
                              onClick={h.column.getToggleSortingHandler()}
                              className={`-mx-1 inline-flex items-center gap-1 rounded px-1 uppercase tracking-[inherit] transition hover:text-[color:var(--acn-ink)] ${
                                sort ? "text-[color:var(--acn-ink)]" : ""
                              }`}
                            >
                              {label}
                              {sort === "asc" ? (
                                <ArrowUp size={12} className="text-[color:var(--acn-purple)]" aria-hidden="true" />
                              ) : sort === "desc" ? (
                                <ArrowDown size={12} className="text-[color:var(--acn-purple)]" aria-hidden="true" />
                              ) : (
                                <ArrowUpDown size={12} className="opacity-40" aria-hidden="true" />
                              )}
                            </button>
                          ) : (
                            label
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    data-clickable="true"
                    onClick={() => setSelected(row.original)}
                    className="group"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className={COL_CLASS[cell.column.id] ?? ""}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
                {table.getRowModel().rows.length === 0 && (
                  <tr>
                    <td colSpan={columns.length}>
                      <NoMatches onClear={clearAllFilters} hasFilters={activeFilterCount > 0} />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ---------- Mobile / tablet list ---------- */}
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:hidden">
          {filtered.map((r) => {
            const note = isAdmin ? notesByEid[r.eid] : null;
            return (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setSelected(r)}
                  className="acn-card block h-full w-full p-3.5 text-left transition hover:border-[color:var(--acn-line-strong)] active:bg-[color:var(--acn-bg-2)]"
                >
                  <span className="flex items-start gap-3">
                    <Avatar name={r.fullName} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="truncate font-medium text-[color:var(--acn-ink)]">{r.fullName}</span>
                        <StatusPill bucket={r.bucket} unknown={r.unknown} />
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-[color:var(--acn-muted)]">
                        {fmtText(r.jobFamily)}
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[color:var(--acn-ink-2)]">
                        <LevelPill raw={r.managementLevel} />
                        <span>
                          From <span className="font-medium tabular-nums">{fmtShortDate(r.firstStaffableDate)}</span>
                        </span>
                        {r.currentProject && (
                          <span className="truncate text-[color:var(--acn-muted)]">· {r.currentProject}</span>
                        )}
                      </span>
                      {note && (
                        <span className="mt-2 flex items-start gap-1.5 text-xs text-[color:var(--acn-ink-2)]">
                          <StickyNote size={12} className="mt-0.5 shrink-0 text-[color:var(--acn-purple)]" aria-hidden="true" />
                          <span className="line-clamp-2">{note.body}</span>
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
          {filtered.length === 0 && (
            <li className="acn-card sm:col-span-2">
              <NoMatches onClear={clearAllFilters} hasFilters={activeFilterCount > 0} />
            </li>
          )}
        </ul>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--acn-line)] pt-5 text-xs text-[color:var(--acn-muted)]">
          <p>
            Last ingested{" "}
            <span className="font-medium tabular-nums text-[color:var(--acn-ink-2)]">{fmtDate(snapshot.ingestedAt)}</span>
          </p>
          <p>Bench Tool · Accenture</p>
        </footer>
      </main>

      <ResourceDetailDialog
        resource={selected}
        onClose={() => setSelected(null)}
        showNotes={isAdmin}
        onNoteChange={(eid, latest) => setNoteOverrides((prev) => ({ ...prev, [eid]: latest }))}
      />
    </div>
  );
}

/* ----------------------- subcomponents ----------------------- */

/** "Dublin, 1 Grand Canal Square" → "Dublin" (full value goes in the tooltip). */
function shortLocation(location: string | null): string {
  if (!location) return "—";
  return location.split(",")[0].trim() || location;
}

/** Compact version of the availability category for the table cell. */
function shortCategory(raw: string | null): string {
  const s = formatAvailableCategory(raw);
  return s.replace(/^Resource\s+Now\s+Staffable\s*/i, "Now · ");
}

function uniqueSorted(values: (string | null)[]): string[] {
  const set = new Set<string>();
  for (const v of values) {
    if (v && v.trim()) set.add(v);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

/** Single-select level chip; clicking the active chip again returns to All. */
function LevelFilterChip({
  label,
  title,
  count,
  active,
  onClick,
}: {
  label: string;
  title?: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={title}
      className={`acn-chip shrink-0 ${count === 0 && !active ? "opacity-50" : ""}`}
    >
      {label}
      <span className="acn-chip-count">{count}</span>
    </button>
  );
}

/** Top three skills by proficiency, with a "+N" overflow badge. */
function KeySkillsCell({ raw }: { raw: string | null }) {
  const skills = sortSkillsByLevel(parseSkillString(raw));
  if (skills.length === 0) {
    return <span className="text-[color:var(--acn-faint)]">—</span>;
  }
  const top = skills.slice(0, 3);
  const overflow = skills.length - top.length;
  return (
    <div className="flex min-w-40 max-w-56 flex-wrap gap-1">
      {top.map((s, i) => (
        <span
          key={`${s.name}-${i}`}
          className={`inline-flex items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
            s.level ? SKILL_LEVEL_PILL[s.level] : NEUTRAL_PILL
          }`}
          title={s.level ? `${s.name} — ${s.level}` : s.name}
        >
          {s.name}
        </span>
      ))}
      {overflow > 0 && (
        <span
          className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[color:var(--acn-muted)]"
          title={skills.slice(3).map((s) => s.name).join(", ")}
        >
          +{overflow}
        </span>
      )}
    </div>
  );
}

function LatestNoteCell({ note }: { note: NoteDto | null }) {
  if (!note) return <span className="text-[color:var(--acn-faint)]">—</span>;
  return (
    <span
      className="line-clamp-2 block max-w-56 text-xs leading-5"
      title={`${note.body}\n— ${note.authorName}, ${fmtDate(note.createdAt)}`}
    >
      {note.body}
    </span>
  );
}

function NoMatches({ onClear, hasFilters }: { onClear: () => void; hasFilters: boolean }) {
  return (
    <EmptyState
      title="No matching people"
      hint={hasFilters ? "Try removing a filter or checking the spelling of the name." : undefined}
      action={
        hasFilters ? (
          <button type="button" onClick={onClear} className="acn-btn acn-btn-secondary acn-btn-sm">
            Clear filters
          </button>
        ) : undefined
      }
    />
  );
}

function downloadCsv(
  rows: ResourceListDto[],
  snapshotDate: string,
  notesByEid: Record<string, NoteDto | null> | null,
) {
  const cols: Array<{ key: keyof ResourceListDto; header: string }> = [
    { key: "fullName", header: "Name" },
    { key: "eid", header: "EID" },
    { key: "managementLevel", header: "Management Level" },
    { key: "jobFamily", header: "Job Family" },
    { key: "jobFamilyGroup", header: "Job Family Group" },
    { key: "orgUnitL4", header: "Practice" },
    { key: "location", header: "Location" },
    { key: "country", header: "Country" },
    { key: "metroCity", header: "Metro City" },
    { key: "bucket", header: "Bucket" },
    { key: "firstStaffableDate", header: "First Staffable Date" },
    { key: "weeksOut", header: "Weeks Out" },
    { key: "allocationPct", header: "Allocation %" },
    { key: "currentProject", header: "Current Project" },
    { key: "currentProjectEnd", header: "Available Date" },
    { key: "skills", header: "Skills" },
  ];
  const escape = (v: unknown) => {
    if (v == null) return "";
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headers = cols.map((c) => c.header);
  if (notesByEid) headers.push("Latest Note");
  const lines = [headers.join(",")];
  for (const row of rows) {
    const cells = cols.map((c) => escape(row[c.key]));
    if (notesByEid) cells.push(escape(notesByEid[row.eid]?.body));
    lines.push(cells.join(","));
  }
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bench_${snapshotDate.slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
