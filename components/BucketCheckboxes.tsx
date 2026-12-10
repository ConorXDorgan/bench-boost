"use client";

import { Check } from "lucide-react";
import { BUCKETS, BUCKET_DOT, BUCKET_LABEL, toggleBucket, type BucketFilter } from "@/lib/format";

interface Props {
  selected: BucketFilter;
  onChange: (next: BucketFilter) => void;
  size?: "sm" | "md";
}

/** Availability filter: one checkbox chip per bucket. */
export default function BucketCheckboxes({ selected, onChange, size = "md" }: Props) {
  const sizing = size === "sm" ? "h-7 px-2.5 text-xs" : "";
  return (
    <fieldset className="inline-flex flex-wrap items-center gap-1.5">
      <legend className="sr-only">Availability</legend>
      {BUCKETS.map((b) => {
        const checked = selected.includes(b);
        return (
          <label key={b} data-active={checked} className={`acn-chip has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[color:var(--acn-purple)] ${sizing} ${checked ? "" : "text-[color:var(--acn-faint)]"}`}>
            <input
              type="checkbox"
              checked={checked}
              onChange={() => onChange(toggleBucket(selected, b))}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={`flex h-3.5 w-3.5 items-center justify-center rounded-[4px] border transition ${
                checked
                  ? "border-[color:var(--acn-purple)] bg-[color:var(--acn-purple)] text-white"
                  : "border-[color:var(--acn-line-strong)] bg-white"
              }`}
            >
              {checked && <Check size={10} strokeWidth={3.5} />}
            </span>
            <span className={`h-1.5 w-1.5 rounded-full ${BUCKET_DOT[b]} ${checked ? "" : "opacity-50"}`} aria-hidden="true" />
            {BUCKET_LABEL[b]}
          </label>
        );
      })}
    </fieldset>
  );
}
