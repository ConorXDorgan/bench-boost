/**
 * Initials avatar with the brand purple gradient.
 * Used in bench rows, the profile dialog and AI candidate cards.
 */
const SIZES = {
  sm: "h-8 w-8 text-[11px]",
  md: "h-10 w-10 text-xs",
  lg: "h-12 w-12 text-sm",
} as const;

export default function Avatar({
  name,
  size = "sm",
}: {
  name: string;
  size?: keyof typeof SIZES;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <span
      aria-hidden="true"
      className={`acn-gradient-purple inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold tracking-wide text-white ring-2 ring-white ${SIZES[size]}`}
    >
      {initials || "·"}
    </span>
  );
}
