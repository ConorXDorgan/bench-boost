"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Lock, Trash2 } from "lucide-react";
import Spinner from "@/components/Spinner";
import Avatar from "@/components/Avatar";
import { MAX_NOTE_CHARS, type NoteDto } from "@/lib/resourceDto";

interface Props {
  eid: string;
  onLatestChange: (eid: string, latest: NoteDto | null) => void;
}

function fmtNoteTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function NotesPanel({ eid, onLatestChange }: Props) {
  const [loaded, setLoaded] = useState<{ eid: string; notes: NoteDto[] } | null>(null);
  const [loadFailedFor, setLoadFailedFor] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const notes = loaded?.eid === eid ? loaded.notes : null;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/notes?eid=${encodeURIComponent(eid)}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<{ notes: NoteDto[] }>;
      })
      .then((data) => {
        setLoadFailedFor(null);
        setLoaded({ eid, notes: data.notes });
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadFailedFor(eid);
      });
    return () => controller.abort();
  }, [eid]);

  function update(next: NoteDto[]) {
    setLoaded({ eid, notes: next });
    onLatestChange(eid, next[0] ?? null);
  }

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !notes) return;
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eid, body }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't save the note.");
      update([data.note as NoteDto, ...notes]);
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the note.");
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(id: string) {
    if (!notes) return;
    setConfirmId(null);
    setError(null);
    setDeletingId(id);
    try {
      const res = await fetch(`/api/notes/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      update(notes.filter((n) => n.id !== id));
    } catch {
      setError("Couldn't delete the note.");
    } finally {
      setDeletingId(null);
    }
  }

  const remaining = MAX_NOTE_CHARS - draft.length;

  return (
    <div>
      <form onSubmit={onAdd}>
        <label htmlFor="note-draft" className="sr-only">
          Add a note
        </label>
        <div className="overflow-hidden rounded-xl border border-[color:var(--acn-line-strong)] bg-white transition focus-within:border-[color:var(--acn-purple)] focus-within:shadow-[0_0_0_3px_rgba(161,0,255,0.14)]">
          <textarea
            id="note-draft"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            maxLength={MAX_NOTE_CHARS}
            rows={2}
            placeholder="e.g. To be extended, Stephen to reach out and confirm"
            className="block w-full resize-y bg-transparent px-3 py-2.5 text-sm placeholder:text-[color:var(--acn-faint)] focus:outline-none"
          />
          <div className="flex items-center justify-between gap-3 border-t border-[color:var(--acn-line)] bg-[color:var(--acn-bg)] px-3 py-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] text-[color:var(--acn-muted)]">
              <Lock size={11} aria-hidden="true" />
              Admins only · kept across imports
              {draft.length > MAX_NOTE_CHARS * 0.8 && (
                <span className="tabular-nums"> · {remaining} left</span>
              )}
            </p>
            <button
              type="submit"
              disabled={saving || !notes || !draft.trim()}
              className="acn-btn acn-btn-primary acn-btn-sm"
            >
              {saving && <Spinner label="Saving note" />}
              Add note
            </button>
          </div>
        </div>
      </form>

      {error && (
        <p role="alert" className="mt-2 text-xs text-[color:var(--acn-danger-ink)]">
          {error}
        </p>
      )}

      <div className="mt-4">
        {notes == null ? (
          loadFailedFor === eid ? (
            <p className="text-xs text-[color:var(--acn-danger-ink)]">Couldn&apos;t load notes. Close and reopen to retry.</p>
          ) : (
            <p className="inline-flex items-center gap-2 text-xs text-[color:var(--acn-muted)]">
              <Spinner label="Loading notes" />
              Loading notes…
            </p>
          )
        ) : notes.length === 0 ? (
          <p className="text-xs text-[color:var(--acn-muted)]">No notes yet.</p>
        ) : (
          <ol className="space-y-3">
            {notes.map((n, i) => (
              <li key={n.id} className="flex gap-3">
                <Avatar name={n.authorName} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
                    <span className="font-semibold text-[color:var(--acn-ink)]">{n.authorName}</span>
                    <time dateTime={n.createdAt} className="text-[color:var(--acn-muted)]">
                      {fmtNoteTime(n.createdAt)}
                    </time>
                    {i === 0 && (
                      <span className="rounded bg-[color:var(--acn-purple-50)] px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-[color:var(--acn-purple-700)]">
                        Latest
                      </span>
                    )}
                    <span className="ml-auto">
                      {confirmId === n.id ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="text-[color:var(--acn-ink-2)]">Delete?</span>
                          <button
                            type="button"
                            onClick={() => onDelete(n.id)}
                            className="font-semibold text-[color:var(--acn-danger-ink)] hover:underline"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmId(null)}
                            className="text-[color:var(--acn-muted)] hover:underline"
                          >
                            Keep
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmId(n.id)}
                          disabled={deletingId === n.id}
                          aria-label={`Delete note from ${n.authorName}`}
                          className="inline-flex items-center gap-1 text-[color:var(--acn-muted)] hover:text-[color:var(--acn-danger-ink)] disabled:opacity-50"
                        >
                          {deletingId === n.id ? <Spinner label="Deleting" /> : <Trash2 size={13} aria-hidden="true" />}
                        </button>
                      )}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-line rounded-lg rounded-tl-sm bg-[color:var(--acn-bg)] px-3 py-2 text-sm leading-6 text-[color:var(--acn-ink-2)] ring-1 ring-inset ring-[color:var(--acn-line)]">
                    {n.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
