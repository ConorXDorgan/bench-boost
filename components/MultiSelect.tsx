"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

interface Props {
  /** Visible label on the trigger button (e.g. "Job Family"). */
  label: string;
  /** Full universe of options to choose from. */
  options: string[];
  /** Currently-selected values. */
  selected: string[];
  /** Called with the new selection on every change. */
  onChange: (next: string[]) => void;
  /** "md" (default) matches the Bench filters; "sm" is a denser variant. */
  size?: "sm" | "md";
}

/**
 * Multi-select chip with a searchable popover.
 *
 * Uses a document-level mousedown listener for outside-click detection
 * rather than an invisible overlay, which would swallow clicks on other
 * controls behind it.
 */
export default function MultiSelect({ label, options, selected, onChange, size = "md" }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onEscape);
    };
  }, [open]);

  const hasSelection = selected.length > 0;
  const summary =
    selected.length === 1 ? selected[0] : hasSelection ? `${selected.length} selected` : null;

  return (
    <div ref={wrapperRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        data-active={hasSelection}
        className={`acn-chip max-w-64 ${size === "sm" ? "h-7 px-2.5 text-xs" : ""}`}
      >
        <span className={hasSelection ? "font-semibold" : ""}>{label}</span>
        {summary && (
          <span className="truncate font-normal text-[color:var(--acn-purple-700)]/80">
            · {summary}
          </span>
        )}
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`shrink-0 opacity-60 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div
          id={panelId}
          className="absolute left-0 z-30 mt-1.5 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-[color:var(--acn-line)] bg-white shadow-[var(--acn-shadow-lg)]"
        >
          <div className="relative border-b border-[color:var(--acn-line)] p-2">
            <Search
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute left-4.5 top-1/2 -translate-y-1/2 text-[color:var(--acn-faint)]"
            />
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Filter ${label.toLowerCase()}…`}
              aria-label={`Filter ${label.toLowerCase()}`}
              className="acn-input h-8 pl-8"
            />
          </div>
          <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-[color:var(--acn-muted)]">
            <span>
              <span className="font-semibold text-[color:var(--acn-ink)]">{selected.length}</span> of{" "}
              {options.length} selected
            </span>
            <button
              type="button"
              disabled={!hasSelection}
              className="font-medium text-[color:var(--acn-purple)] hover:underline disabled:text-[color:var(--acn-faint)] disabled:no-underline"
              onClick={() => onChange([])}
            >
              Clear
            </button>
          </div>
          <div className="max-h-64 overflow-auto border-t border-[color:var(--acn-line)] p-1">
            {filteredOptions.map((opt) => {
              const checked = selected.includes(opt);
              return (
                <label
                  key={opt}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] has-[:focus-visible]:bg-[color:var(--acn-bg-2)] ${
                    checked ? "bg-[color:var(--acn-purple-50)]" : "hover:bg-[color:var(--acn-bg-2)]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      onChange(checked ? selected.filter((s) => s !== opt) : [...selected, opt])
                    }
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? "border-[color:var(--acn-purple)] bg-[color:var(--acn-purple)] text-white"
                        : "border-[color:var(--acn-line-strong)] bg-white"
                    }`}
                  >
                    {checked && <Check size={11} strokeWidth={3} />}
                  </span>
                  <span className="truncate text-[color:var(--acn-ink)]" title={opt}>
                    {opt}
                  </span>
                </label>
              );
            })}
            {filteredOptions.length === 0 && (
              <p className="px-2 py-4 text-center text-xs text-[color:var(--acn-muted)]">No matches</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
