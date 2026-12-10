"use client";

import {
  NEUTRAL_PILL,
  SKILL_LEVELS,
  SKILL_LEVEL_PILL,
  parseSkillString,
  sortSkillsByLevel,
  type SkillLevel,
} from "@/lib/skills";

/** Compact key for the skill-level colours. */
export function SkillLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[color:var(--acn-muted)]">
      {SKILL_LEVELS.map((lvl) => (
        <span key={lvl} className="inline-flex items-center gap-1.5">
          <span className={`inline-block h-2 w-2 rounded-full ${dotForLevel(lvl)}`} />
          {lvl}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-2 w-2 rounded-full bg-[color:var(--acn-line-strong)]" />
        Unspecified
      </span>
    </div>
  );
}

function dotForLevel(lvl: SkillLevel): string {
  switch (lvl) {
    case "Master":
      return "bg-[color:var(--acn-purple)]";
    case "Expert":
      return "bg-[color:var(--acn-success)]";
    case "Advanced":
      return "bg-sky-500";
    case "Intermediate":
      return "bg-[color:var(--acn-warn)]";
    case "Beginner":
      return "bg-[color:var(--acn-neutral)]";
  }
}

interface SkillBubblesProps {
  raw: string | null | undefined;
  emptyMessage?: string;
}

/** Skill chips, highest proficiency first, coloured by level. */
export function SkillBubbles({ raw, emptyMessage = "—" }: SkillBubblesProps) {
  const skills = sortSkillsByLevel(parseSkillString(raw));
  if (skills.length === 0) {
    return <span className="text-sm text-[color:var(--acn-faint)]">{emptyMessage}</span>;
  }
  return (
    <ul className="flex flex-wrap gap-1.5">
      {skills.map((s, i) => {
        const cls = s.level ? SKILL_LEVEL_PILL[s.level] : NEUTRAL_PILL;
        return (
          <li
            key={`${s.name}-${i}`}
            title={s.level ? `${s.name} — ${s.level}` : s.name}
            className={`inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${cls}`}
          >
            <span className="truncate">{s.name}</span>
            {s.level && <span className="sr-only">({s.level})</span>}
          </li>
        );
      })}
    </ul>
  );
}
