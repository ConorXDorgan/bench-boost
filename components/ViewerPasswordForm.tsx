"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, AlertCircle, KeyRound } from "lucide-react";
import Spinner from "@/components/Spinner";
import { fmtDate } from "@/lib/format";

interface Status {
  enabled: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export default function ViewerPasswordForm({ initial }: { initial: Status }) {
  const [status, setStatus] = useState(initial);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState<"save" | "disable" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function send(method: "PUT" | "DELETE", body?: object) {
    const res = await fetch("/api/admin/viewer-password", {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
    return data as { updatedAt: string; updatedBy: string | null };
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (password !== confirm) {
      setMessage({ ok: false, text: "Passwords don't match." });
      return;
    }
    setPending("save");
    try {
      const data = await send("PUT", { password });
      setStatus({ enabled: true, updatedAt: data.updatedAt, updatedBy: data.updatedBy });
      setPassword("");
      setConfirm("");
      setMessage({ ok: true, text: "Viewer password saved. Existing viewers have been signed out." });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Something went wrong." });
    } finally {
      setPending(null);
    }
  }

  async function onDisable() {
    setMessage(null);
    setPending("disable");
    try {
      const data = await send("DELETE");
      setStatus({ enabled: false, updatedAt: data.updatedAt, updatedBy: data.updatedBy });
      setMessage({ ok: true, text: "Viewer access disabled. Existing viewers have been signed out." });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Something went wrong." });
    } finally {
      setPending(null);
    }
  }

  return (
    <section aria-labelledby="viewer-access-heading" className="acn-card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 p-5 sm:p-6">
        <div className="flex gap-3.5">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[color:var(--acn-purple-50)] text-[color:var(--acn-purple)]"
          >
            <KeyRound size={17} />
          </span>
          <div>
            <h2 id="viewer-access-heading" className="text-base font-semibold text-[color:var(--acn-ink)]">
              Viewer access
            </h2>
            <p className="mt-1 max-w-prose text-sm leading-6 text-[color:var(--acn-ink-2)]">
              Viewers sign in with this shared password and can see the Bench and Skills pages. They
              can&apos;t upload, use the AI assistant, see notes or open this page.
            </p>
            {status.updatedAt && (
              <p className="mt-2 text-xs text-[color:var(--acn-muted)]">
                Last changed {fmtDate(status.updatedAt)}
                {status.updatedBy ? ` by ${status.updatedBy}` : ""}
              </p>
            )}
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
            status.enabled
              ? "bg-[color:var(--acn-success-50)] text-[color:var(--acn-success-ink)] ring-[color:var(--acn-success)]/30"
              : "bg-[color:var(--acn-neutral-50)] text-[color:var(--acn-ink-2)] ring-[color:var(--acn-line-strong)]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${status.enabled ? "bg-[color:var(--acn-success)]" : "bg-[color:var(--acn-neutral)]"}`}
          />
          {status.enabled ? "Enabled" : "Disabled"}
        </span>
      </div>

      <form onSubmit={onSave} className="border-t border-[color:var(--acn-line)] bg-[color:var(--acn-bg)]/60 p-5 sm:p-6">
        {message && (
          <p
            role={message.ok ? "status" : "alert"}
            className={`mb-4 flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm ${
              message.ok
                ? "bg-[color:var(--acn-success-50)] text-[color:var(--acn-success-ink)]"
                : "bg-[color:var(--acn-danger-50)] text-[color:var(--acn-danger-ink)]"
            }`}
          >
            {message.ok ? (
              <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            )}
            {message.text}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="viewer-password" className="acn-label">
              {status.enabled ? "New password" : "Password"}
            </label>
            <input
              id="viewer-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="acn-input"
            />
            <p className="mt-1.5 text-xs text-[color:var(--acn-muted)]">At least 8 characters.</p>
          </div>
          <div>
            <label htmlFor="viewer-password-confirm" className="acn-label">
              Confirm password
            </label>
            <input
              id="viewer-password-confirm"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="acn-input"
            />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button type="submit" disabled={pending !== null} className="acn-btn acn-btn-primary">
            {pending === "save" && <Spinner label="Saving" />}
            {status.enabled ? "Change password" : "Enable viewer access"}
          </button>
          {status.enabled && (
            <button
              type="button"
              onClick={onDisable}
              disabled={pending !== null}
              className="acn-btn acn-btn-ghost text-[color:var(--acn-danger-ink)] hover:bg-[color:var(--acn-danger-50)]"
            >
              {pending === "disable" && <Spinner label="Disabling" />}
              Disable viewer access
            </button>
          )}
          <p className="text-xs text-[color:var(--acn-muted)] sm:ml-auto">Saving signs out existing viewers.</p>
        </div>
      </form>
    </section>
  );
}
