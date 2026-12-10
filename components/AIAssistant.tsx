"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, Check, ExternalLink, FileText, Mail, Paperclip, RotateCcw, Sparkles, X } from "lucide-react";
import AccentureLogoLoader from "@/components/AccentureLogoLoader";
import Avatar from "@/components/Avatar";
import Spinner from "@/components/Spinner";
import TypewriterTitle from "@/components/TypewriterTitle";
import type { StaffingResponse } from "@/lib/ai/prompt";

interface Props {
  snapshotDate: string | null;
  benchSize: number;
}

type Status = "idle" | "loading" | "result" | "error";

const SUGGESTIONS = [
  "Senior Salesforce solution architect to lead a 6-month CRM migration for a public-sector client",
  "Cloud data engineer with Snowflake + dbt experience, available within 2 weeks",
  "Manager-level Java backend dev for a regulated banking project, Dublin preferred",
];

interface AttachedFile {
  name: string;
  chars: number;
  truncated: boolean;
}

export default function AIAssistant({ snapshotDate, benchSize }: Props) {
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [response, setResponse] = useState<StaffingResponse | null>(null);
  const [submittedBrief, setSubmittedBrief] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");

  // File-upload state for job-spec / proposal ingestion.
  const [attachedFile, setAttachedFile] = useState<AttachedFile | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const focusInput = useCallback(() => {
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, []);

  useEffect(() => {
    if (status === "idle") focusInput();
  }, [status, focusInput]);

  const uploadFile = useCallback(async (file: File) => {
    setExtracting(true);
    setExtractError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/ai/extract-file", {
        method: "POST",
        body: formData,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body?.ok) {
        throw new Error(
          typeof body?.error === "string"
            ? body.error
            : `Upload failed (${res.status})`,
        );
      }
      setInput(body.text as string);
      setAttachedFile({
        name: body.fileName as string,
        chars: body.chars as number,
        truncated: Boolean(body.truncated),
      });
    } catch (err) {
      setExtractError(
        err instanceof Error ? err.message : "Failed to read the file.",
      );
    } finally {
      setExtracting(false);
    }
  }, []);

  const clearAttachedFile = useCallback(() => {
    setAttachedFile(null);
    setExtractError(null);
  }, []);

  const canSubmit = input.trim().length > 0 && status !== "loading" && benchSize > 0;

  const submit = useCallback(async () => {
    const brief = input.trim();
    if (!brief) return;
    setStatus("loading");
    setErrorMsg("");
    setResponse(null);
    setSubmittedBrief(brief);
    try {
      const res = await fetch("/api/ai/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body?.ok) {
        throw new Error(typeof body?.error === "string" ? body.error : `Request failed (${res.status})`);
      }
      setResponse(body.data as StaffingResponse);
      setStatus("result");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong.");
      setStatus("error");
    }
  }, [input]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canSubmit) {
      e.preventDefault();
      submit();
    }
  };

  const reset = () => {
    setStatus("idle");
    setResponse(null);
    setErrorMsg("");
    setSubmittedBrief("");
    focusInput();
  };

  return (
    <div className="min-h-[calc(100dvh-var(--acn-nav-h))]">
      <main
        className={`mx-auto flex w-full max-w-3xl flex-col px-4 sm:px-6 ${
          status === "idle" ? "min-h-[calc(100dvh-var(--acn-nav-h))] justify-center py-10" : "py-6 lg:py-8"
        }`}
      >
        {status === "idle" && (
          <Hero
            snapshotDate={snapshotDate}
            benchSize={benchSize}
            disabled={benchSize === 0}
            input={input}
            setInput={(v) => {
              // The file chip stays as provenance while editing; it only
              // clears when the textarea is emptied.
              setInput(v);
              if (v.length === 0) setAttachedFile(null);
            }}
            onSubmit={submit}
            canSubmit={canSubmit}
            onKeyDown={handleKeyDown}
            textareaRef={textareaRef}
            onPickSuggestion={(s) => {
              setInput(s);
              setAttachedFile(null);
              focusInput();
            }}
            attachedFile={attachedFile}
            extracting={extracting}
            extractError={extractError}
            onUpload={uploadFile}
            onClearFile={() => {
              clearAttachedFile();
              setInput("");
              focusInput();
            }}
          />
        )}

        {status === "loading" && (
          <div className="space-y-3">
            <BriefCard brief={submittedBrief} />
            <div className="acn-card">
              <AccentureLogoLoader />
            </div>
          </div>
        )}

        {status === "result" && response && (
          <ResultView brief={submittedBrief} response={response} onReset={reset} />
        )}

        {status === "error" && (
          <div className="space-y-3">
            <BriefCard brief={submittedBrief} />
            <div role="alert" className="rounded-xl border border-rose-200 bg-[color:var(--acn-danger-50)] p-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-[color:var(--acn-danger-ink)]">
                <AlertTriangle size={16} aria-hidden="true" />
                The AI couldn&apos;t respond
              </p>
              <p className="mt-1 text-sm text-rose-900/80">{errorMsg}</p>
              <div className="mt-4 flex gap-2">
                <button onClick={() => submit()} className="acn-btn acn-btn-dark acn-btn-sm">
                  <RotateCcw size={13} aria-hidden="true" />
                  Try again
                </button>
                <button onClick={reset} className="acn-btn acn-btn-secondary acn-btn-sm">
                  Edit brief
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function BriefCard({ brief, onReset }: { brief: string; onReset?: () => void }) {
  return (
    <div className="acn-card flex items-start justify-between gap-4 px-5 py-4">
      <div className="min-w-0">
        <p className="acn-eyebrow">Your brief</p>
        <p className="mt-1.5 line-clamp-4 whitespace-pre-wrap text-sm leading-6 text-[color:var(--acn-ink)]">{brief}</p>
      </div>
      {onReset && (
        <button onClick={onReset} className="acn-btn acn-btn-secondary acn-btn-sm shrink-0">
          New search
        </button>
      )}
    </div>
  );
}

/* -------------------- Idle hero -------------------- */

function Hero({
  snapshotDate,
  benchSize,
  disabled,
  input,
  setInput,
  onSubmit,
  canSubmit,
  onKeyDown,
  textareaRef,
  onPickSuggestion,
  attachedFile,
  extracting,
  extractError,
  onUpload,
  onClearFile,
}: {
  snapshotDate: string | null;
  benchSize: number;
  disabled: boolean;
  input: string;
  setInput: (v: string) => void;
  onSubmit: () => void;
  canSubmit: boolean;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onPickSuggestion: (s: string) => void;
  attachedFile: AttachedFile | null;
  extracting: boolean;
  extractError: string | null;
  onUpload: (file: File) => void;
  onClearFile: () => void;
}) {
  return (
    <div className="flex w-full flex-col items-center text-center">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--acn-purple-50)] px-3 py-1 text-xs font-medium text-[color:var(--acn-purple-700)]">
        <Sparkles size={13} aria-hidden="true" />
        AI staffing assistant
      </span>

      <TypewriterTitle
        text="Who do you need to staff"
        highlight="?"
        className="mt-5 text-3xl font-semibold tracking-tight text-[color:var(--acn-ink)] sm:text-[2.75rem] sm:leading-tight"
        highlightClassName="text-[color:var(--acn-purple)]"
      />
      <p className="mt-3 max-w-lg text-sm leading-6 text-[color:var(--acn-ink-2)] sm:text-[15px]">
        Describe the role, client and must-have skills. The assistant reads the current bench and
        ranks the best fits by skills, availability and level.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) onSubmit();
        }}
        className="mt-8 w-full"
      >
        <div
          className={`overflow-hidden rounded-2xl border bg-white text-left shadow-[var(--acn-shadow-md)] transition focus-within:border-[color:var(--acn-purple)] focus-within:shadow-[0_0_0_4px_rgba(161,0,255,0.10),var(--acn-shadow-md)] ${
            disabled ? "border-[color:var(--acn-line)] opacity-60" : "border-[color:var(--acn-line-strong)]"
          }`}
        >
          {attachedFile && (
            <div className="flex items-center gap-2 border-b border-[color:var(--acn-line)] bg-[color:var(--acn-purple-50)]/50 px-4 py-2 text-xs text-[color:var(--acn-ink-2)]">
              <FileText size={14} className="shrink-0 text-[color:var(--acn-purple)]" aria-hidden="true" />
              <span className="truncate">
                Loaded from <span className="font-medium text-[color:var(--acn-ink)]">{attachedFile.name}</span>
                <span className="text-[color:var(--acn-muted)]"> · {attachedFile.chars.toLocaleString()} chars</span>
                {attachedFile.truncated && (
                  <span className="text-[color:var(--acn-warn-ink)]"> · truncated to 50k chars</span>
                )}
              </span>
              <button
                type="button"
                onClick={onClearFile}
                className="ml-auto rounded-md p-1 text-[color:var(--acn-muted)] transition hover:bg-white hover:text-[color:var(--acn-ink)]"
                aria-label="Remove attached file"
              >
                <X size={14} />
              </button>
            </div>
          )}

          <label htmlFor="ai-brief" className="sr-only">
            Staffing brief
          </label>
          <textarea
            id="ai-brief"
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            disabled={disabled}
            rows={4}
            placeholder={
              disabled
                ? "Seed or upload a bench workbook first."
                : "e.g. Senior data engineer for an Azure data platform build, Dublin, starting January…"
            }
            className="block max-h-72 min-h-[7.5rem] w-full resize-y bg-transparent px-5 py-4 text-[15px] leading-6 text-[color:var(--acn-ink)] placeholder:text-[color:var(--acn-faint)] focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 px-3 pb-3">
            <FileUploadButton
              disabled={disabled || extracting}
              extracting={extracting}
              hasFile={Boolean(attachedFile)}
              onPickFile={onUpload}
            />
            <div className="flex items-center gap-3">
              <span className="hidden text-[11px] text-[color:var(--acn-faint)] sm:inline">
                <kbd className="acn-kbd">⌘/Ctrl</kbd> + <kbd className="acn-kbd">Enter</kbd>
              </span>
              <button type="submit" disabled={!canSubmit} className="acn-btn acn-btn-primary">
                Find candidates
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {extractError && (
          <p role="alert" className="mt-2 text-left text-xs text-[color:var(--acn-danger-ink)]">
            {extractError}
          </p>
        )}

        <p className="mt-3 text-xs text-[color:var(--acn-muted)]">
          {benchSize > 0 ? (
            <>
              Searching <span className="font-medium text-[color:var(--acn-ink-2)]">{benchSize.toLocaleString()}</span>{" "}
              staffable people · snapshot{" "}
              <span className="font-medium tabular-nums text-[color:var(--acn-ink-2)]">{snapshotDate ?? "—"}</span>
            </>
          ) : (
            <>No bench snapshot loaded</>
          )}
        </p>

        {!disabled && !attachedFile && input.length === 0 && (
          <div className="mt-8 text-left">
            <p className="acn-eyebrow mb-2.5 text-center">Try an example</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {SUGGESTIONS.map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => onPickSuggestion(s)}
                  className="group rounded-xl border border-[color:var(--acn-line)] bg-white p-3 text-left text-xs leading-5 text-[color:var(--acn-ink-2)] transition hover:border-[color:var(--acn-purple)] hover:shadow-[var(--acn-shadow-md)]"
                >
                  <span className="line-clamp-3">{s}</span>
                  <span className="mt-2 inline-flex items-center gap-1 font-medium text-[color:var(--acn-purple)] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    Use this <ArrowRight size={12} aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

/* -------------------- Result view -------------------- */

function ResultView({
  brief,
  response,
  onReset,
}: {
  brief: string;
  response: StaffingResponse;
  onReset: () => void;
}) {
  return (
    <div className="w-full space-y-3">
      <BriefCard brief={brief} onReset={onReset} />

      <div className="acn-card p-5">
        <h2 className="acn-eyebrow flex items-center gap-1.5 text-[color:var(--acn-ink)]">
          <Sparkles size={13} className="text-[color:var(--acn-purple)]" aria-hidden="true" />
          Summary
        </h2>
        <p className="mt-2 text-sm leading-6 text-[color:var(--acn-ink-2)]">{response.summary}</p>

        {response.noFitNote && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-[color:var(--acn-warn-50)] p-3 text-xs leading-5 text-[color:var(--acn-warn-ink)]">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p>
              <strong className="font-semibold">Heads up: </strong>
              {response.noFitNote}
            </p>
          </div>
        )}
      </div>

      {response.candidates.length > 0 && (
        <>
          <p className="px-1 pt-2 text-sm text-[color:var(--acn-muted)]">
            {response.candidates.length} candidate{response.candidates.length === 1 ? "" : "s"}, best fit first
          </p>
          <ol className="space-y-3">
            {response.candidates.map((c, i) => (
              <li key={c.eid + i}>
                <CandidateCard index={i + 1} candidate={c} />
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

function CandidateCard({
  index,
  candidate,
}: {
  index: number;
  candidate: StaffingResponse["candidates"][number];
}) {
  const score = Math.max(0, Math.min(100, candidate.fitScore || 0));
  return (
    <article className="acn-card overflow-hidden transition hover:shadow-[var(--acn-shadow-md)]">
      <div className="flex items-start gap-4 p-5">
        <div className="relative shrink-0">
          <Avatar name={candidate.name} size="lg" />
          <span className="absolute -bottom-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[color:var(--acn-ink)] px-1 text-[10px] font-semibold text-white ring-2 ring-white">
            {index}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold tracking-tight text-[color:var(--acn-ink)]">{candidate.name}</h3>
          <p className="mt-0.5 text-xs text-[color:var(--acn-muted)]">
            {candidate.eid}
            {candidate.managementLevel ? ` · ${candidate.managementLevel}` : ""}
            {candidate.jobFamily ? ` · ${candidate.jobFamily}` : ""}
          </p>
        </div>
        <FitScore score={score} />
      </div>
      <p className="-mt-2 px-5 pb-4 text-sm leading-6 text-[color:var(--acn-ink-2)] sm:pl-[5.25rem]">
        {candidate.reasoning}
      </p>

      {(candidate.strengths.length > 0 || candidate.caveats.length > 0) && (
        <div className="grid grid-cols-1 gap-4 px-5 pb-4 sm:grid-cols-2 sm:pl-[5.25rem]">
          {candidate.strengths.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[color:var(--acn-ink)]">Strengths</p>
              <ul className="space-y-1">
                {candidate.strengths.map((s, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs leading-5 text-[color:var(--acn-ink-2)]">
                    <Check size={13} className="mt-0.5 shrink-0 text-[color:var(--acn-success)]" strokeWidth={2.5} aria-hidden="true" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {candidate.caveats.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[color:var(--acn-ink)]">Caveats</p>
              <ul className="space-y-1">
                {candidate.caveats.map((s, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs leading-5 text-[color:var(--acn-ink-2)]">
                    <AlertTriangle size={12} className="mt-1 shrink-0 text-[color:var(--acn-warn)]" aria-hidden="true" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[color:var(--acn-line)] bg-[color:var(--acn-bg)] px-5 py-3 text-xs text-[color:var(--acn-ink-2)]">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              candidate.weeksOut != null && candidate.weeksOut <= 0
                ? "bg-[color:var(--acn-success)]"
                : "bg-[color:var(--acn-warn)]"
            }`}
            aria-hidden="true"
          />
          {candidate.availability}
        </span>
        {candidate.firstStaffable && (
          <span className="text-[color:var(--acn-muted)]">First staffable {candidate.firstStaffable}</span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {candidate.email ? (
            <a
              href={`mailto:${candidate.email}?subject=${encodeURIComponent(
                `Bench availability — ${candidate.name}`,
              )}`}
              className="acn-btn acn-btn-dark acn-btn-sm"
            >
              <Mail size={13} aria-hidden="true" />
              Contact
            </a>
          ) : (
            <span className="acn-btn acn-btn-sm cursor-not-allowed border-dashed border-[color:var(--acn-line-strong)] text-[color:var(--acn-faint)]" title="No email address on record">
              <Mail size={13} aria-hidden="true" />
              Contact
            </span>
          )}
          {candidate.workdayUrl ? (
            <a href={candidate.workdayUrl} target="_blank" rel="noreferrer" className="acn-btn acn-btn-secondary acn-btn-sm">
              Workday
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          ) : (
            <span className="acn-btn acn-btn-sm cursor-not-allowed border-dashed border-[color:var(--acn-line-strong)] text-[color:var(--acn-faint)]" title="No Workday link on record">
              Workday
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

function FileUploadButton({
  disabled,
  extracting,
  hasFile,
  onPickFile,
}: {
  disabled: boolean;
  extracting: boolean;
  hasFile: boolean;
  onPickFile: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClick = () => {
    if (disabled) return;
    inputRef.current?.click();
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) onPickFile(file);
  };

  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={handleClick} disabled={disabled} className="acn-btn acn-btn-ghost acn-btn-sm">
        {extracting ? (
          <>
            <Spinner className="h-3.5 w-3.5" label="Extracting" />
            Extracting…
          </>
        ) : (
          <>
            <Paperclip size={14} aria-hidden="true" />
            {hasFile ? "Replace spec" : "Attach spec"}
          </>
        )}
      </button>
      <span className="hidden text-[11px] text-[color:var(--acn-faint)] md:inline">PDF, DOCX or TXT, up to 10 MB</span>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
        className="hidden"
        onChange={handleChange}
      />
    </div>
  );
}

/** Circular 0–100 fit score. */
function FitScore({ score }: { score: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const tone = score >= 80 ? "var(--acn-purple)" : score >= 60 ? "var(--acn-purple-700)" : "var(--acn-neutral)";
  return (
    <div className="flex shrink-0 flex-col items-center" aria-label={`Fit score ${score} out of 100`}>
      <div className="relative h-14 w-14">
        <svg viewBox="0 0 56 56" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="28" cy="28" r={r} fill="none" stroke="var(--acn-bg-2)" strokeWidth="5" />
          <circle
            cx="28"
            cy="28"
            r={r}
            fill="none"
            stroke={tone}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - score / 100)}
            className="transition-[stroke-dashoffset] duration-700"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-base font-semibold tabular-nums text-[color:var(--acn-ink)]">
          {score}
        </span>
      </div>
      <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-[color:var(--acn-muted)]">Fit</span>
    </div>
  );
}
