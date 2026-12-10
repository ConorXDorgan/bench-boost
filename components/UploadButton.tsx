"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Upload } from "lucide-react";
import Spinner from "@/components/Spinner";

interface UploadResult {
  ok?: boolean;
  snapshotDate?: string;
  resourceCount?: number;
  bucketCounts?: { available: number; coming: number; not_available: number };
  error?: string;
  missingColumns?: string[];
}

export default function UploadButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const pending = uploading || refreshing;
  const [feedback, setFeedback] = useState<UploadResult | null>(null);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const body: UploadResult = await res.json();
      setFeedback(body);
      if (res.ok) startRefresh(() => router.refresh());
    } catch (err) {
      setFeedback({ error: err instanceof Error ? err.message : "Upload failed" });
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        disabled={pending}
        onClick={() => inputRef.current?.click()}
        className="acn-btn acn-btn-dark"
      >
        {pending ? (
          <>
            <Spinner label={uploading ? "Uploading" : "Refreshing dashboard"} />
            {uploading ? "Uploading…" : "Refreshing dashboard…"}
          </>
        ) : (
          <>
            <Upload size={15} aria-hidden="true" />
            Upload new file
          </>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx"
        onChange={onChange}
        className="hidden"
      />
      {(feedback?.ok || feedback?.error) && (
        <div
          role={feedback.ok ? "status" : "alert"}
          className={`absolute right-0 top-full z-10 mt-2 flex w-72 items-start gap-2 rounded-lg border bg-white p-3 text-xs shadow-[var(--acn-shadow-md)] ${
            feedback.ok
              ? "border-[color:var(--acn-success)]/40 text-[color:var(--acn-success-ink)]"
              : "border-rose-200 text-[color:var(--acn-danger-ink)]"
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 size={15} className="mt-px shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle size={15} className="mt-px shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1">
            {feedback.ok ? (
              <p>
                Loaded {feedback.resourceCount} resources (snapshot {feedback.snapshotDate}).
              </p>
            ) : (
              <p>
                {feedback.error}
                {feedback.missingColumns && feedback.missingColumns.length > 0 && (
                  <span className="mt-1 block text-[11px] opacity-80">
                    Missing: {feedback.missingColumns.slice(0, 5).join(", ")}
                    {feedback.missingColumns.length > 5 ? "…" : ""}
                  </span>
                )}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss"
            className="-m-1 rounded p-1 text-[color:var(--acn-muted)] hover:text-[color:var(--acn-ink)]"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
