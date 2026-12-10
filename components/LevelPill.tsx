import { LEVEL_PILL_BY_NUM, LEVEL_PILL_DEFAULT, formatLevelTitle, parseManagementLevel } from "@/lib/format";

/**
 * Coloured pill for an Accenture management level, keyed by the numeric
 * level so the colour stays stable if the title text varies.
 */
export default function LevelPill({ raw }: { raw: string | null }) {
  if (!raw) return <span className="text-[color:var(--acn-faint)]">—</span>;
  const { num, title } = parseManagementLevel(raw);
  const colours = num != null ? LEVEL_PILL_BY_NUM[num] : undefined;
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
        colours ?? LEVEL_PILL_DEFAULT
      }`}
      title={raw}
    >
      {num != null && <span className="tabular-nums opacity-60">L{num}</span>}
      {formatLevelTitle(title)}
    </span>
  );
}
