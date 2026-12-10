"use client";

import { useEffect, useState } from "react";

const STATUS_MESSAGES = [
  "Reading the bench data",
  "Reviewing skill profiles",
  "Matching availability windows",
  "Weighing seniority and timing",
  "Scoring candidate fit",
  "Drafting recommendations",
];

interface Props {
  /** Optional fixed status label. If omitted, status messages cycle automatically. */
  label?: string;
  /** Estimated wait time shown beneath the status, e.g. "10–20 seconds". */
  hint?: string;
}

/**
 * Brand loader: an animated chevron with a status line. Without a `label`
 * it cycles through the AI steps and shows them as a progress list.
 */
export default function AccentureLogoLoader({ label, hint }: Props) {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (label) return;
    const interval = window.setInterval(() => {
      setIdx((i) => Math.min(i + 1, STATUS_MESSAGES.length - 1));
    }, 2400);
    return () => window.clearInterval(interval);
  }, [label]);

  const message = label ?? STATUS_MESSAGES[idx];

  return (
    <div
      className="flex flex-col items-center justify-center gap-5 px-6 py-10 text-center"
      role="status"
      aria-live="polite"
    >
      <div className="acn-logo-pulse relative h-16 w-16">
        <ChevronStroke className="acn-logo-stroke" />
        <ChevronStroke className="acn-logo-stroke acn-logo-stroke-2" opacity={0.5} />
        <ChevronStroke className="acn-logo-stroke acn-logo-stroke-3" opacity={0.22} />
      </div>

      <div className="min-h-[2.75rem] max-w-sm">
        <p
          key={message}
          className="acn-status-swap inline-flex items-center gap-1 text-sm font-medium text-[color:var(--acn-ink)]"
        >
          {message}
          <span className="ml-0.5 inline-flex items-center gap-0.5" aria-hidden="true">
            <span className="acn-logo-dot inline-block h-1 w-1 rounded-full bg-[color:var(--acn-purple)]" />
            <span className="acn-logo-dot acn-logo-dot-2 inline-block h-1 w-1 rounded-full bg-[color:var(--acn-purple)]" />
            <span className="acn-logo-dot acn-logo-dot-3 inline-block h-1 w-1 rounded-full bg-[color:var(--acn-purple)]" />
          </span>
        </p>
        <p className="mt-1.5 text-xs text-[color:var(--acn-muted)]">
          {hint ?? "Usually takes 10–20 seconds."}
        </p>
      </div>

      {!label && (
        <ol className="flex items-center gap-1.5" aria-hidden="true">
          {STATUS_MESSAGES.map((m, i) => (
            <li
              key={m}
              className={`h-1 rounded-full transition-all duration-500 ${
                i < idx
                  ? "w-4 bg-[color:var(--acn-purple)]"
                  : i === idx
                    ? "w-8 bg-[color:var(--acn-purple)]"
                    : "w-4 bg-[color:var(--acn-line-strong)]"
              }`}
            />
          ))}
        </ol>
      )}
    </div>
  );
}

function ChevronStroke({ className, opacity = 1 }: { className: string; opacity?: number }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className="absolute inset-0 h-full w-full text-[color:var(--acn-purple)]"
      style={{ opacity }}
      aria-hidden="true"
    >
      <path
        d="M 28 18 L 78 50 L 28 82"
        stroke="currentColor"
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        className={className}
      />
    </svg>
  );
}
