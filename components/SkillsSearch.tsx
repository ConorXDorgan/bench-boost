"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Check, Plus, Search, X } from "lucide-react";
import Avatar from "@/components/Avatar";
import PageHeader from "@/components/PageHeader";
import StatusPill from "@/components/StatusPill";
import LevelPill from "@/components/LevelPill";
import EmptyState from "@/components/EmptyState";
import MultiSelect from "@/components/MultiSelect";
import BucketCheckboxes from "@/components/BucketCheckboxes";
import BusinessUnitToggle, { useBusinessUnit } from "@/components/BusinessUnitToggle";
import ResourceDetailDialog from "@/components/ResourceDetailDialog";
import {
  fmtShortDate,
  fmtText,
  parseManagementLevel,
  BUCKETS,
  type BucketFilter,
} from "@/lib/format";
import type { ResourceListDto, SnapshotDto } from "@/lib/resourceDto";
import {
  NEUTRAL_PILL,
  SKILL_LEVEL_PILL,
  SKILL_LEVEL_RANK,
  parseSkillString,
  type SkillLevel,
} from "@/lib/skills";

type MatchMode = "all" | "any";
type MinLevel = "any" | SkillLevel;

interface Props {
  snapshot: SnapshotDto;
  isAdmin: boolean;
}

/* The minimum-proficiency floor uses the same rank ordering as SKILL_LEVEL_RANK.
   "Any" = 0 (include null-level skills too). */
const MIN_LEVEL_OPTIONS: Array<{ value: MinLevel; label: string; rank: number }> = [
  { value: "any", label: "Any proficiency", rank: 0 },
  { value: "Beginner", label: "Beginner or higher", rank: SKILL_LEVEL_RANK.Beginner },
  { value: "Intermediate", label: "Intermediate or higher", rank: SKILL_LEVEL_RANK.Intermediate },
  { value: "Advanced", label: "Advanced or higher", rank: SKILL_LEVEL_RANK.Advanced },
  { value: "Expert", label: "Expert or higher", rank: SKILL_LEVEL_RANK.Expert },
  { value: "Master", label: "Master only", rank: SKILL_LEVEL_RANK.Master },
];

/** Treat null proficiency as below Beginner — so it satisfies "Any" only. */
function meetsMinLevel(skillLevel: SkillLevel | null, minRank: number): boolean {
  if (minRank === 0) return true;
  if (!skillLevel) return false;
  return SKILL_LEVEL_RANK[skillLevel] >= minRank;
}

export default function SkillsSearch({ snapshot, isAdmin }: Props) {
  const { businessUnits, businessUnit, setBusinessUnit, resources } = useBusinessUnit(
    snapshot.resources,
  );
  const [skillQuery, setSkillQuery] = useState("");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [minLevel, setMinLevel] = useState<MinLevel>("any");
  const [matchMode, setMatchMode] = useState<MatchMode>("all");
  const [bucketFilter, setBucketFilter] = useState<BucketFilter>([...BUCKETS]);
  const [employeeLevels, setEmployeeLevels] = useState<string[]>([]);
  const [selected, setSelected] = useState<ResourceListDto | null>(null);

  const deferredSkillQuery = useDeferredValue(skillQuery);
  const deferredSelectedSkills = useDeferredValue(selectedSkills);
  const deferredBucket = useDeferredValue(bucketFilter);

  const minRank = MIN_LEVEL_OPTIONS.find((o) => o.value === minLevel)?.rank ?? 0;

  /**
   * Distinct management-level strings present in the snapshot, sorted by the
   * leading level number ascending (most senior first). Unnumbered values
   * (e.g. "Accenture Leadership") sort above the numbered ones.
   */
  const employeeLevelOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of resources) {
      const raw = r.managementLevel?.trim();
      if (raw) set.add(raw);
    }
    return [...set].sort((a, b) => {
      const na = parseManagementLevel(a).num;
      const nb = parseManagementLevel(b).num;
      if (na != null && nb != null) return na - nb;
      if (na != null) return 1; // numbered values come after unnumbered ("Accenture Leadership")
      if (nb != null) return -1;
      return a.localeCompare(b);
    });
  }, [resources]);

  /**
   * Pre-compute, for each resource, the set of skill names they have at or
   * above the current minimum proficiency. Recomputes only when the snapshot
   * or the proficiency floor changes — not on every keystroke in the search.
   */
  const resourceSkillIndex = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const r of resources) {
      const set = new Set<string>();
      for (const s of parseSkillString(r.skills)) {
        if (!meetsMinLevel(s.level, minRank)) continue;
        set.add(s.name);
      }
      map.set(r.id, set);
    }
    return map;
  }, [resources, minRank]);

  /** Aggregate count per skill (post-min-level filter). */
  const skillCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const set of resourceSkillIndex.values()) {
      for (const name of set) {
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
    return counts;
  }, [resourceSkillIndex]);

  /**
   * Skills shown in the catalog: filtered by the search box, then sorted by
   * count descending. When the search box is empty, cap at the top 60 to
   * keep the DOM light; when searching, show every match.
   */
  const skillCatalog = useMemo(() => {
    const q = deferredSkillQuery.trim().toLowerCase();
    const all = [...skillCounts.entries()]
      .filter(([name]) => (q ? name.toLowerCase().includes(q) : true))
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    return q ? all : all.slice(0, 60);
  }, [skillCounts, deferredSkillQuery]);

  const totalSkillCount = skillCounts.size;

  /** Resources that satisfy: bucket + employee level + every selected skill (AND) or any (OR). */
  const matchedResources = useMemo(() => {
    const levelSet = new Set(employeeLevels);
    return resources.filter((r) => {
      if (!deferredBucket.includes(r.bucket)) return false;
      if (levelSet.size > 0 && !levelSet.has(r.managementLevel ?? "")) return false;
      if (deferredSelectedSkills.length === 0) return false;
      const skills = resourceSkillIndex.get(r.id) ?? new Set<string>();
      if (matchMode === "all") {
        return deferredSelectedSkills.every((s) => skills.has(s));
      }
      return deferredSelectedSkills.some((s) => skills.has(s));
    });
  }, [
    resources,
    deferredBucket,
    employeeLevels,
    deferredSelectedSkills,
    matchMode,
    resourceSkillIndex,
  ]);

  const toggleSkill = (name: string) => {
    setSelectedSkills((prev) =>
      prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name],
    );
  };

  const clearAll = () => {
    setSelectedSkills([]);
    setSkillQuery("");
  };

  return (
    <div className="min-h-screen">
      <main className="mx-auto max-w-[88rem] px-4 py-6 sm:px-6 lg:py-8">
        <PageHeader
          eyebrow="Skills search"
          title="Find people by skill"
          description={
            <>
              Pick skills from the {totalSkillCount.toLocaleString()} tagged in the current snapshot,
              set a minimum proficiency, and see who has them.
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

        <div className="mt-5 grid grid-cols-1 items-start gap-4 lg:grid-cols-[21rem_minmax(0,1fr)]">
          <SkillCatalog
            query={skillQuery}
            onQueryChange={setSkillQuery}
            minLevel={minLevel}
            onMinLevelChange={setMinLevel}
            entries={skillCatalog}
            totalSkillCount={totalSkillCount}
            selected={selectedSkills}
            onToggle={toggleSkill}
          />

          <PeopleResults
            selectedSkills={selectedSkills}
            onRemoveSkill={(name) => toggleSkill(name)}
            onClearAll={clearAll}
            matchMode={matchMode}
            onMatchModeChange={setMatchMode}
            bucketFilter={bucketFilter}
            onBucketChange={setBucketFilter}
            employeeLevels={employeeLevels}
            employeeLevelOptions={employeeLevelOptions}
            onEmployeeLevelsChange={setEmployeeLevels}
            matchedResources={matchedResources}
            totalResourceCount={resources.length}
            onSelectResource={setSelected}
            minRank={minRank}
          />
        </div>
      </main>

      <ResourceDetailDialog
        resource={selected}
        onClose={() => setSelected(null)}
        showNotes={isAdmin}
      />
    </div>
  );
}

/* -------------------- Skill catalog (left panel) -------------------- */

function SkillCatalog({
  query,
  onQueryChange,
  minLevel,
  onMinLevelChange,
  entries,
  totalSkillCount,
  selected,
  onToggle,
}: {
  query: string;
  onQueryChange: (v: string) => void;
  minLevel: MinLevel;
  onMinLevelChange: (v: MinLevel) => void;
  entries: Array<[string, number]>;
  totalSkillCount: number;
  selected: string[];
  onToggle: (name: string) => void;
}) {
  const maxCount = entries.reduce((m, [, c]) => Math.max(m, c), 1);
  return (
    <aside
      aria-label="Skill catalog"
      className="acn-card flex max-h-[55vh] flex-col overflow-hidden lg:sticky lg:top-[calc(var(--acn-nav-h)+1rem)] lg:max-h-[calc(100dvh-var(--acn-nav-h)-2rem)]"
    >
      <div className="space-y-2.5 border-b border-[color:var(--acn-line)] p-3">
        <div className="flex items-baseline justify-between gap-2 px-0.5">
          <h2 className="text-sm font-semibold text-[color:var(--acn-ink)]">Skills</h2>
          <p className="text-xs tabular-nums text-[color:var(--acn-muted)]">
            {query.trim()
              ? `${entries.length.toLocaleString()} match${entries.length === 1 ? "" : "es"}`
              : entries.length === totalSkillCount
                ? `${totalSkillCount.toLocaleString()} total`
                : `Top ${entries.length} of ${totalSkillCount.toLocaleString()}`}
          </p>
        </div>

        <div className="relative">
          <Search
            size={15}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--acn-faint)]"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search skills…"
            aria-label="Search skills"
            className="acn-input pl-9"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="min-level" className="shrink-0 text-xs text-[color:var(--acn-muted)]">
            Min level
          </label>
          <select
            id="min-level"
            value={minLevel}
            onChange={(e) => onMinLevelChange(e.target.value as MinLevel)}
            className="acn-input h-8 flex-1 cursor-pointer text-[13px]"
          >
            {MIN_LEVEL_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <ul className="flex-1 overflow-y-auto p-1.5">
        {entries.length === 0 ? (
          <li className="px-4 py-8 text-center text-xs text-[color:var(--acn-muted)]">
            {query.trim() ? "No skills match that search." : "No skills found in the snapshot."}
          </li>
        ) : (
          entries.map(([name, count]) => {
            const active = selected.includes(name);
            return (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => onToggle(name)}
                  aria-pressed={active}
                  className={`group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition ${
                    active ? "bg-[color:var(--acn-purple-50)]" : "hover:bg-[color:var(--acn-bg-2)]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md transition ${
                      active
                        ? "bg-[color:var(--acn-purple)] text-white"
                        : "border border-[color:var(--acn-line-strong)] text-[color:var(--acn-faint)] group-hover:border-[color:var(--acn-purple)] group-hover:text-[color:var(--acn-purple)]"
                    }`}
                  >
                    {active ? <Check size={12} strokeWidth={3} /> : <Plus size={12} strokeWidth={2.5} />}
                  </span>
                  <span
                    className={`min-w-0 flex-1 truncate text-[13px] ${
                      active ? "font-medium text-[color:var(--acn-purple-700)]" : "text-[color:var(--acn-ink)]"
                    }`}
                    title={name}
                  >
                    {name}
                  </span>
                  <span className="flex w-14 shrink-0 items-center gap-1.5" aria-label={`${count} people`}>
                    <span className="h-1 flex-1 overflow-hidden rounded-full bg-[color:var(--acn-bg-2)]">
                      <span
                        className="block h-full rounded-full bg-[color:var(--acn-line-strong)]"
                        style={{ width: `${(count / maxCount) * 100}%` }}
                      />
                    </span>
                    <span className="w-5 text-right text-[11px] font-medium tabular-nums text-[color:var(--acn-muted)]">
                      {count}
                    </span>
                  </span>
                </button>
              </li>
            );
          })
        )}
      </ul>
    </aside>
  );
}

/* -------------------- People results (right panel) -------------------- */

function PeopleResults({
  selectedSkills,
  onRemoveSkill,
  onClearAll,
  matchMode,
  onMatchModeChange,
  bucketFilter,
  onBucketChange,
  employeeLevels,
  employeeLevelOptions,
  onEmployeeLevelsChange,
  matchedResources,
  totalResourceCount,
  onSelectResource,
  minRank,
}: {
  selectedSkills: string[];
  onRemoveSkill: (name: string) => void;
  onClearAll: () => void;
  matchMode: MatchMode;
  onMatchModeChange: (m: MatchMode) => void;
  bucketFilter: BucketFilter;
  onBucketChange: (b: BucketFilter) => void;
  employeeLevels: string[];
  employeeLevelOptions: string[];
  onEmployeeLevelsChange: (next: string[]) => void;
  matchedResources: ResourceListDto[];
  totalResourceCount: number;
  onSelectResource: (r: ResourceListDto) => void;
  minRank: number;
}) {
  return (
    <section aria-label="Matching people" className="min-w-0 space-y-3">
      {/* Selected skills + match controls */}
      <div className="acn-card">
        <div className="flex min-h-14 flex-wrap items-center gap-2 p-3">
          {selectedSkills.length === 0 ? (
            <p className="px-1 text-sm text-[color:var(--acn-muted)]">
              No skills selected yet. Pick one or more from the list.
            </p>
          ) : (
            <>
              <span className="acn-eyebrow mr-1">Skills</span>
              {selectedSkills.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => onRemoveSkill(name)}
                  className="inline-flex h-7 max-w-full items-center gap-1 rounded-full bg-[color:var(--acn-purple)] pl-3 pr-2 text-xs font-medium text-white transition hover:bg-[color:var(--acn-purple-700)]"
                  aria-label={`Remove ${name}`}
                >
                  <span className="truncate">{name}</span>
                  <X size={13} aria-hidden="true" />
                </button>
              ))}
              <button
                type="button"
                onClick={onClearAll}
                className="ml-auto text-xs font-medium text-[color:var(--acn-purple)] hover:underline"
              >
                Clear all
              </button>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--acn-line)] p-3">
          <div role="radiogroup" aria-label="Match mode" className="acn-segment">
            {(["all", "any"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={matchMode === m}
                onClick={() => onMatchModeChange(m)}
                className="acn-segment-item h-7 text-xs"
              >
                {m === "all" ? "Has all" : "Has any"}
              </button>
            ))}
          </div>
          <BucketCheckboxes selected={bucketFilter} onChange={onBucketChange} size="sm" />
          <MultiSelect
            label="Level"
            size="sm"
            options={employeeLevelOptions}
            selected={employeeLevels}
            onChange={onEmployeeLevelsChange}
          />
        </div>
      </div>

      <p className="px-1 text-sm text-[color:var(--acn-muted)]" aria-live="polite">
        {selectedSkills.length === 0 ? (
          <>{totalResourceCount.toLocaleString()} people in scope</>
        ) : (
          <>
            <span className="font-semibold text-[color:var(--acn-ink)]">
              {matchedResources.length.toLocaleString()}
            </span>{" "}
            of {totalResourceCount.toLocaleString()} people match
          </>
        )}
      </p>

      <div className="acn-card overflow-hidden">
        {selectedSkills.length === 0 ? (
          <EmptyState
            icon={<Search size={18} />}
            title="Start with a skill"
            hint="Choose at least one skill from the list to see who has it."
          />
        ) : matchedResources.length === 0 ? (
          <EmptyState
            title="No matches"
            hint={
              matchMode === "all"
                ? "Nobody has every selected skill at this proficiency. Try 'Has any' or lower the minimum level."
                : "Nobody has any of the selected skills at this proficiency."
            }
            action={
              matchMode === "all" && selectedSkills.length > 1 ? (
                <button
                  type="button"
                  onClick={() => onMatchModeChange("any")}
                  className="acn-btn acn-btn-secondary acn-btn-sm"
                >
                  Switch to Has any
                </button>
              ) : undefined
            }
          />
        ) : (
          <ResultTable
            resources={matchedResources}
            selectedSkills={selectedSkills}
            minRank={minRank}
            onSelectResource={onSelectResource}
          />
        )}
      </div>
    </section>
  );
}

/** The selected skills a person holds (at or above the floor), with their levels. */
function MatchedSkills({
  raw,
  selectedSkills,
  minRank,
}: {
  raw: string | null;
  selectedSkills: string[];
  minRank: number;
}) {
  const wanted = new Set(selectedSkills);
  const hits = parseSkillString(raw).filter((s) => wanted.has(s.name) && meetsMinLevel(s.level, minRank));
  return (
    <span className="flex flex-wrap gap-1">
      {hits.map((s, i) => (
        <span
          key={`${s.name}-${i}`}
          title={s.level ? `${s.name} — ${s.level}` : s.name}
          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
            s.level ? SKILL_LEVEL_PILL[s.level] : NEUTRAL_PILL
          }`}
        >
          {s.name}
          {s.level && <span className="opacity-60">· {s.level}</span>}
        </span>
      ))}
    </span>
  );
}

function ResultTable({
  resources,
  selectedSkills,
  minRank,
  onSelectResource,
}: {
  resources: ResourceListDto[];
  selectedSkills: string[];
  minRank: number;
  onSelectResource: (r: ResourceListDto) => void;
}) {
  return (
    <>
      {/* Desktop */}
      <div className="hidden overflow-x-auto md:block">
        <table className="acn-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Level</th>
              <th>Matching skills</th>
              <th>Status</th>
              <th>First staffable</th>
            </tr>
          </thead>
          <tbody>
            {resources.map((r) => (
              <tr key={r.id} data-clickable="true" onClick={() => onSelectResource(r)} className="group">
                <td>
                  <button type="button" className="-my-1 flex items-center gap-2.5 rounded-md py-1 pr-2 text-left">
                    <Avatar name={r.fullName} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-[color:var(--acn-ink)] group-hover:text-[color:var(--acn-purple-700)]">
                        {r.fullName}
                      </span>
                      <span className="block truncate text-xs text-[color:var(--acn-muted)]">
                        {fmtText(r.jobFamily)}
                      </span>
                    </span>
                  </button>
                </td>
                <td>
                  <LevelPill raw={r.managementLevel} />
                </td>
                <td>
                  <MatchedSkills raw={r.skills} selectedSkills={selectedSkills} minRank={minRank} />
                </td>
                <td>
                  <StatusPill bucket={r.bucket} unknown={r.unknown} />
                </td>
                <td className="whitespace-nowrap tabular-nums">{fmtShortDate(r.firstStaffableDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile */}
      <ul className="divide-y divide-[color:var(--acn-line)] md:hidden">
        {resources.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onSelectResource(r)}
              className="flex w-full items-start gap-3 px-3.5 py-3 text-left active:bg-[color:var(--acn-bg-2)]"
            >
              <Avatar name={r.fullName} />
              <span className="min-w-0 flex-1">
                <span className="flex items-start justify-between gap-2">
                  <span className="truncate font-medium text-[color:var(--acn-ink)]">{r.fullName}</span>
                  <StatusPill bucket={r.bucket} unknown={r.unknown} />
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[color:var(--acn-muted)]">
                  <LevelPill raw={r.managementLevel} />
                  From {fmtShortDate(r.firstStaffableDate)}
                </span>
                <span className="mt-2 block">
                  <MatchedSkills raw={r.skills} selectedSkills={selectedSkills} minRank={minRank} />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
