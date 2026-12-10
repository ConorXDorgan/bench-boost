"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Spinner from "@/components/Spinner";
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
  const small = "rounded-full border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-700 transition hover:border-black disabled:opacity-40";

  return (
    <section id="backlog" className="mt-8 rounded-xl border border-neutral-200 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-black">Feedback backlog</h2>
          <p className="mt-1 max-w-prose text-sm text-neutral-600">
            Press Shift+F12 on any page to add an item. {items ? `${openCount} open of ${items.length}.` : ""}
            {source?.url && (
              <>
                {" "}
                <a href={source.url} target="_blank" rel="noreferrer" className="text-[color:var(--acn-purple)] hover:underline">
                  View on GitHub
                </a>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="inline-flex items-center gap-1.5">
            Show
            <select value={show} onChange={(e) => setShow(e.target.value as Show)} className="rounded-full border border-neutral-200 bg-white px-2 py-1">
              <option value="open">Open</option>
              <option value="done">Done</option>
              <option value="all">All</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-1.5">
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-full border border-neutral-200 bg-white px-2 py-1">
              <option value="rank">Backlog order</option>
              <option value="new">Newest first</option>
              <option value="old">Oldest first</option>
            </select>
          </label>
        </div>
      </div>

      {actionError && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionError}
        </p>
      )}

      <div className="mt-5">
        {loadError ? (
          <p className="text-sm text-rose-700">{loadError}</p>
        ) : !items ? (
          <p className="inline-flex items-center gap-2 text-sm text-neutral-500">
            <Spinner label="Loading backlog" />
            Loading backlog…
          </p>
        ) : visible.length === 0 ? (
          <p className="text-sm text-neutral-500">Nothing here.</p>
        ) : (
          <ul className="space-y-3">
            {visible.map((i) => {
              const rankIdx = ranked.findIndex((r) => r.id === i.id);
              return (
                <li key={i.id} className="grid grid-cols-1 gap-4 rounded-lg border border-neutral-200 p-3 sm:grid-cols-[160px_1fr]">
                  {i.shot_url ? (
                    <a href={i.shot_url} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element -- auth-protected API image */}
                      <img src={i.shot_url} alt={`Screenshot for ${i.id}`} loading="lazy" className="w-full rounded-md border border-neutral-200" />
                    </a>
                  ) : (
                    <div className="flex h-24 items-center justify-center rounded-md border border-dashed border-neutral-200 text-xs text-neutral-400">
                      No screenshot
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                      <span className="rounded-full bg-neutral-100 px-2 py-0.5 font-medium text-black">{i.id}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-medium ${
                          i.status === "done" ? "bg-[color:var(--acn-success-50)] text-[#00766a]" : "bg-[color:var(--acn-warn-50)] text-[#8a5300]"
                        }`}
                      >
                        {i.status === "done" ? "Done" : "Open"}
                      </span>
                      <span>{i.scope === "page" ? "Whole page" : "Elements"}</span>
                      {where(i) && <span>{where(i)}</span>}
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
                          className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-[color:var(--acn-purple)] focus:outline-none"
                        />
                        <div className="mt-1 flex gap-2">
                          <button
                            type="button"
                            className={small}
                            disabled={!editing.note.trim()}
                            onClick={() => {
                              setEditing(null);
                              void patch(i.id, { note: editing.note.trim() });
                            }}
                          >
                            Save
                          </button>
                          <button type="button" className={small} onClick={() => setEditing(null)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2 whitespace-pre-wrap text-sm text-neutral-800">{i.note}</p>
                    )}
                    {i.resolution && <p className="mt-1 text-sm text-[#00766a]">Done: {i.resolution}</p>}
                    {i.targets[0] && (
                      <p className="mt-1 truncate font-mono text-[11px] text-neutral-400" title={i.targets.map((t) => t.selector).join("\n")}>
                        {i.targets[0].selector}
                        {i.targets.length > 1 ? ` (+${i.targets.length - 1})` : ""}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {busy === i.id && <Spinner label="Saving" />}
                      <button
                        type="button"
                        className={small}
                        disabled={busy !== null}
                        onClick={() => patch(i.id, { status: i.status === "done" ? "open" : "done" })}
                      >
                        {i.status === "done" ? "Reopen" : "Mark done"}
                      </button>
                      <button type="button" className={small} disabled={busy !== null} onClick={() => setEditing({ id: i.id, note: i.note })}>
                        Edit
                      </button>
                      {sort === "rank" && (
                        <>
                          <button type="button" className={small} disabled={busy !== null || rankIdx === 0} onClick={() => move(i.id, -1)} aria-label={`Move ${i.id} up`}>
                            ↑
                          </button>
                          <button
                            type="button"
                            className={small}
                            disabled={busy !== null || rankIdx === ranked.length - 1}
                            onClick={() => move(i.id, 1)}
                            aria-label={`Move ${i.id} down`}
                          >
                            ↓
                          </button>
                        </>
                      )}
                      {confirmDelete === i.id ? (
                        <span className="inline-flex items-center gap-2 text-xs">
                          Delete {i.id}?
                          <button
                            type="button"
                            className="rounded-full bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-700"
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
                          <button type="button" className={small} onClick={() => setConfirmDelete(null)}>
                            Keep
                          </button>
                        </span>
                      ) : (
                        <button type="button" className={`${small} hover:border-rose-600 hover:text-rose-700`} disabled={busy !== null} onClick={() => setConfirmDelete(i.id)}>
                          Delete
                        </button>
                      )}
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
