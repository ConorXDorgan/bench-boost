import { SearchX } from "lucide-react";

/** Centred empty/zero state used by tables, lists and panels. */
export default function EmptyState({
  title,
  hint,
  icon,
  action,
  className = "",
}: {
  title: string;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center gap-2 px-6 py-12 text-center ${className}`}>
      <span
        aria-hidden="true"
        className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-[color:var(--acn-purple-50)] text-[color:var(--acn-purple)]"
      >
        {icon ?? <SearchX size={18} strokeWidth={2} />}
      </span>
      <p className="text-sm font-semibold text-[color:var(--acn-ink)]">{title}</p>
      {hint && <p className="max-w-sm text-xs leading-5 text-[color:var(--acn-muted)]">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
