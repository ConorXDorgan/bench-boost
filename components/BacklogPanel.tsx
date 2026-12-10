"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, ExternalLink, ImageOff, MessageSquarePlus, Pencil, RotateCcw, Trash2 } from "lucide-react";
import Spinner from "@/components/Spinner";
import EmptyState from "@/components/EmptyState";
import type { ItemDto, Source } from "@/lib/backlog/items";

type Show = "open" | "done" | "all";
type Sort = "rank" | "new" | "old";

function ago(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (!Number.isFinite(s)) return "";
  if (s < 60) return "just now";
  const units: [number, string][] = [
    [60, "minute"],
    [3600, "hour"],
    [86400, "day"],
    [604800, "week"],
  ];
  let [size, name] = units[0];
  for (const u of units) if (s >= u[0]) [size, name] = u;
  const n = Math.floor(s / size);
  return `${n} ${name}${n === 1 ? "" : "s"} ago`;
}

async function fetchBacklog(): Promise<{ items: ItemDto[]; source: Source }> {
  const res = await fetch("/api/backlog", { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Couldn't load the backlog.");
  return data;
}

const where = (i: ItemDto) =>
  [i.context.view, i.context.bu, i.context.resource].filter(Boolean).join(" · ");

export default function BacklogPanel() {
  const [items, setItems] = useState<ItemDto[] | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [show, setShow] = useState<Show>("open");
  const [sort, setSort] = useState<Sort>("rank");
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; note: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const load = useCallback(() => {
    let cancelled = false;
    fetchBacklog().then(
      (data) => {
        if (cancelled) return;
        setItems(data.items);
        setSource(data.source);
        setLoadError(null);
      },
      (err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Couldn't load the backlog.");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => load(), [load]);

  /** Apply optimistically, roll back on failure, then reload the real state. */
  async function act(id: string, optimistic: (list: ItemDto[]) => ItemDto[], request: () => Promise<Response>) {
    if (!items) return;
    const before = items;
    setItems(optimistic(items));
    setBusy(id);
    setActionError(null);
    try {
      const res = await request();
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "That change didn't save.");
      }
    } catch (err) {
      setItems(before);
      setActionError(err instanceof Error ? err.message : "That change didn't save.");
    } finally {
      setBusy(null);
      load();
    }
  }

  const patch = (id: string, body: Record<string, string>) =>
    act(
      id,
      (list) => list.map((i) => (i.id === id ? ({ ...i, ...body } as ItemDto) : i)),
      () =>
        fetch(`/api/backlog/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
    );

  const ranked = useMemo(() => [...(items ?? [])].sort((a, b) => a.rank - b.rank || a.number - b.number), [items]);

  function move(id: string, dir: -1 | 1) {
    const idx = ranked.findIndex((i) => i.id === id);
    const swapWith = idx + dir;
    if (swapWith < 0 || swapWith >= ranked.length) return;
    const before = dir === -1 ? ranked[swapWith].id : (ranked[swapWith + 1]?.id ?? null);
    act(
      id,
      (list) => {
        const order = [...ranked];
        [order[idx], order[swapWith]] = [order[swapWith], order[idx]];
        const rank = new Map(order.map((i, n) => [i.id, n]));
        return list.map((i) => ({ ...i, rank: rank.get(i.id) ?? i.rank }));
      },
      () =>
        fetch(`/api/backlog/${id}/move`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ before }),
        }),
    );
  }

  const visible = useMemo(() => {
    const list = ranked.filter((i) => show === "all" || i.status === show);
    if (sort === "new") list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    if (sort === "old") list.sort((a, b) => a.created_at.localeCompare(b.created_at));
    return list;
  }, [ranked, show, sort]);

  const openCount = items?.filter((i) => i.status === "open").length ?? 0;
  const doneCount = (items?.length ?? 0) - openCount;
  const counts: Record<Show, number> = { open: openCount, done: doneCount, all: items?.length ?? 0 };

  return (
    <section id="backlog" aria-labelledby="backlog-heading" className="acn-card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
        <div className="flex gap-3.5">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[color:var(--acn-purple-50)] text-[color:var(--acn-purple)]"
          >
            <MessageSquarePlus size={17} />
          </span>
          <div>
            <h2 id="backlog-heading" className="text-base font-semibold text-[color:var(--acn-ink)]">
              Feedback backlog
            </h2>
            <p className="mt-1 max-w-prose text-sm leading-6 text-[color:var(--acn-ink-2)]">
              Press <kbd className="acn-kbd">Shift+F12</kbd> on any page to add an item.
              {source?.url && (
                <>
                  {" "}
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[color:var(--acn-purple)] hover:underline"
                  >
                    View on GitHub
                    <ExternalLink size={12} aria-hidden="true" />
                  </a>
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[color:var(--acn-line)] bg-[color:var(--acn-bg)]/60 px-5 py-2.5 sm:px-6">
        <div role="radiogroup" aria-label="Show" className="acn-segment">
          {(["open", "done", "all"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={show === v}
              onClick={() => setShow(v)}
              className="acn-segment-item h-7 text-xs"
            >
              {v === "open" ? "Open" : v === "done" ? "Done" : "All"}
              {items && <span className="tabular-nums text-[color:var(--acn-muted)]">{counts[v]}</span>}
            </button>
          ))}
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-[color:var(--acn-muted)]">
          Sort
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="acn-input h-8 w-auto cursor-pointer pr-8 text-xs"
          >
            <option value="rank">Backlog order</option>
            <option value="new">Newest first</option>
            <option value="old">Oldest first</option>
          </select>
        </label>
      </div>

      {actionError && (
        <p role="alert" className="mx-5 mt-4 rounded-lg bg-[color:var(--acn-danger-50)] px-3 py-2 text-sm text-[color:var(--acn-danger-ink)] sm:mx-6">
          {actionError}
        </p>
      )}

      <div className="p-3 sm:p-4">
        {loadError ? (
          <p className="p-3 text-sm text-[color:var(--acn-danger-ink)]">{loadError}</p>
        ) : !items ? (
          <p className="inline-flex items-center gap-2 p-3 text-sm text-[color:var(--acn-muted)]">
            <Spinner label="Loading backlog" />
            Loading backlog…
          </p>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Check size={18} />}
            title={show === "open" ? "Nothing open" : "Nothing here"}
            hint={show === "open" ? "All feedback has been dealt with." : undefined}
            className="py-8"
          />
        ) : (
          <ul className="space-y-2">
            {visible.map((i) => {
              const rankIdx = ranked.findIndex((r) => r.id === i.id);
              const isDone = i.status === "done";
              return (
                <li
                  key={i.id}
                  className={`grid grid-cols-1 gap-4 rounded-xl border border-[color:var(--acn-line)] p-3 transition sm:grid-cols-[140px_minmax(0,1fr)] ${
                    isDone ? "bg-[color:var(--acn-bg)]/70" : "bg-white"
                  }`}
                >
                  {i.shot_url ? (
                    <a href={i.shot_url} target="_blank" rel="noreferrer" className="block self-start overflow-hidden rounded-lg border border-[color:var(--acn-line)]">
                      {/* eslint-disable-next-line @next/next/no-img-element -- auth-protected API image */}
                      <img src={i.shot_url} alt={`Screenshot for ${i.id}`} loading="lazy" className="w-full transition hover:opacity-90" />
                    </a>
                  ) : (
                    <div className="hidden h-20 flex-col items-center justify-center gap-1 rounded-lg bg-[color:var(--acn-bg-2)] text-[11px] text-[color:var(--acn-faint)] sm:flex">
                      <ImageOff size={16} aria-hidden="true" />
                      No screenshot
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[color:var(--acn-muted)]">
                      <span className="font-mono text-[11px] font-semibold text-[color:var(--acn-ink)]">{i.id}</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-px text-[11px] font-medium ${
                          isDone
                            ? "bg-[color:var(--acn-success-50)] text-[color:var(--acn-success-ink)]"
                            : "bg-[color:var(--acn-warn-50)] text-[color:var(--acn-warn-ink)]"
                        }`}
                      >
                        {isDone ? "Done" : "Open"}
                      </span>
                      <span>{i.scope === "page" ? "Whole page" : "Elements"}</span>
                      {where(i) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px]">{where(i)}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span title={i.created_at}>{ago(i.created_at)}</span>
                    </p>

                    {editing?.id === i.id ? (
                      <div className="mt-2">
                        <textarea
                          value={editing.note}
                          onChange={(e) => setEditing({ id: i.id, note: e.target.value })}
                          maxLength={5000}
                          rows={3}
                          aria-label={`Edit note for ${i.id}`}
                          autoFocus
                          className="acn-input"
                        />
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            className="acn-btn acn-btn-primary acn-btn-sm"
                            disabled={!editing.note.trim()}
                            onClick={() => {
                              setEditing(null);
                              void patch(i.id, { note: editing.note.trim() });
                            }}
                          >
                            Save
                          </button>
                          <button type="button" className="acn-btn acn-btn-ghost acn-btn-sm" onClick={() => setEditing(null)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className={`mt-1.5 whitespace-pre-wrap text-sm leading-6 ${isDone ? "text-[color:var(--acn-muted)]" : "text-[color:var(--acn-ink)]"}`}>
                        {i.note}
                      </p>
                    )}
                    {i.resolution && (
                      <p className="mt-1 flex items-start gap-1.5 text-sm text-[color:var(--acn-success-ink)]">
                        <Check size={14} className="mt-1 shrink-0" aria-hidden="true" />
                        {i.resolution}
                      </p>
                    )}
                    {i.targets[0] && (
                      <p
                        className="mt-1 truncate font-mono text-[11px] text-[color:var(--acn-faint)]"
                        title={i.targets.map((t) => t.selector).join("\n")}
                      >
                        {i.targets[0].selector}
                        {i.targets.length > 1 ? ` (+${i.targets.length - 1})` : ""}
                      </p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        className="acn-btn acn-btn-secondary acn-btn-sm"
                        disabled={busy !== null}
                        onClick={() => patch(i.id, { status: isDone ? "open" : "done" })}
                      >
                        {isDone ? <RotateCcw size={13} aria-hidden="true" /> : <Check size={13} aria-hidden="true" />}
                        {isDone ? "Reopen" : "Mark done"}
                      </button>
                      <button
                        type="button"
                        className="acn-btn acn-btn-ghost acn-btn-sm"
                        disabled={busy !== null}
                        onClick={() => setEditing({ id: i.id, note: i.note })}
                      >
                        <Pencil size={13} aria-hidden="true" />
                        Edit
                      </button>
                      {sort === "rank" && (
                        <>
                          <button
                            type="button"
                            className="acn-btn acn-btn-ghost acn-btn-sm w-[1.875rem] px-0"
                            disabled={busy !== null || rankIdx === 0}
                            onClick={() => move(i.id, -1)}
                            aria-label={`Move ${i.id} up`}
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            className="acn-btn acn-btn-ghost acn-btn-sm w-[1.875rem] px-0"
                            disabled={busy !== null || rankIdx === ranked.length - 1}
                            onClick={() => move(i.id, 1)}
                            aria-label={`Move ${i.id} down`}
                          >
                            <ArrowDown size={14} />
                          </button>
                        </>
                      )}
                      <span className="ml-auto inline-flex items-center gap-1.5">
                        {busy === i.id && <Spinner label="Saving" />}
                        {confirmDelete === i.id ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-[color:var(--acn-ink-2)]">
                            Delete {i.id}?
                            <button
                              type="button"
                              className="acn-btn acn-btn-danger acn-btn-sm"
                              onClick={() => {
                                setConfirmDelete(null);
                                void act(
                                  i.id,
                                  (list) => list.filter((x) => x.id !== i.id),
                                  () => fetch(`/api/backlog/${i.id}`, { method: "DELETE" }),
                                );
                              }}
                            >
                              Delete
                            </button>
                            <button type="button" className="acn-btn acn-btn-ghost acn-btn-sm" onClick={() => setConfirmDelete(null)}>
                              Keep
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="acn-btn acn-btn-ghost acn-btn-sm text-[color:var(--acn-muted)] hover:text-[color:var(--acn-danger-ink)]"
                            disabled={busy !== null}
                            onClick={() => setConfirmDelete(i.id)}
                            aria-label={`Delete ${i.id}`}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
