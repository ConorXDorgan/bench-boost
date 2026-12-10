import { createHash } from "node:crypto";

export const STATUSES = ["open", "done"] as const;
export const MAX_NOTE = 5000;
export const MAX_RESOLUTION = 2000;
export const MAX_TARGETS = 20;
export const MAX_SHOT_BYTES = 3_000_000;
const MAX_ATTEMPTS = 4;
const CONTEXT_KEYS = ["view", "bu", "resource", "url", "user_agent"] as const;

export type Status = (typeof STATUSES)[number];

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Target {
  selector: string;
  tag: string;
  text: string;
  label: string;
  rect?: Rect;
}

export interface Viewport {
  w: number;
  h: number;
  dpr: number;
}

export interface ItemContext {
  view?: string;
  bu?: string;
  resource?: string;
  url?: string;
  user_agent?: string;
  viewport?: Viewport;
}

export interface Item {
  number: number;
  status: Status;
  rank: number;
  note: string;
  scope: "page" | "elements";
  targets: Target[];
  context: ItemContext;
  shot: string | null;
  created_at: string;
  updated_at: string;
  resolution: string;
  done_at?: string;
}

export interface ItemDto extends Item {
  id: string;
  shot_url: string | null;
}

export interface Source {
  kind: "github" | "local";
  repo?: string;
  branch?: string;
  folder?: string;
  url?: string;
  path?: string;
}

/** Raw state of the backlog folder, as read by a store. */
export interface RawSnapshot {
  base: string | null;
  itemFiles: Record<string, string>;
  indexHtml: string | null;
  hasReadme: boolean;
}

/** Paths are relative to the backlog folder; null deletes the file. */
export type Changes = Record<string, Uint8Array | string | null>;

export interface Store {
  load(): Promise<RawSnapshot>;
  commit(changes: Changes, message: string, base: string | null): Promise<void>;
  readBytes(rel: string): Promise<Uint8Array | null>;
  describe(): Source;
}

export class BacklogError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** The branch moved between load and commit. */
export class Conflict extends Error {}

export const idOf = (n: number) => `FB-${n}`;
const ID_RE = /^FB-(\d{1,6})$/;
const FILE_RE = /^FB-(\d{1,6})\.json$/;

export function parseId(id: string): number {
  const m = ID_RE.exec(id);
  if (!m) throw new BacklogError("Unknown backlog item.", 404);
  return Number(m[1]);
}

const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/* ---------------- reading ---------------- */

export function parseItems(files: Record<string, string>): Item[] {
  const items: Item[] = [];
  for (const [name, text] of Object.entries(files)) {
    const m = FILE_RE.exec(name);
    if (!m) continue;
    const fileNumber = Number(m[1]);
    let raw: Record<string, unknown>;
    try {
      raw = JSON.parse(text);
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    } catch {
      continue;
    }
    items.push({
      ...(stripApiFields(raw) as Partial<Item>),
      number: fileNumber,
      rank: typeof raw.rank === "number" ? raw.rank : fileNumber,
      status: raw.status === "done" ? "done" : "open",
      note: typeof raw.note === "string" ? raw.note : "",
      scope: raw.scope === "elements" ? "elements" : "page",
      targets: Array.isArray(raw.targets) ? (raw.targets as Target[]) : [],
      context: raw.context && typeof raw.context === "object" ? (raw.context as ItemContext) : {},
      shot: typeof raw.shot === "string" ? raw.shot : null,
      resolution: typeof raw.resolution === "string" ? raw.resolution : "",
      created_at: typeof raw.created_at === "string" ? raw.created_at : "",
      updated_at: typeof raw.updated_at === "string" ? raw.updated_at : "",
    } as Item);
  }
  return sortItems(items);
}

export function sortItems(items: Item[]): Item[] {
  return [...items].sort((a, b) => a.rank - b.rank || a.number - b.number);
}

export function toDto(item: Item): ItemDto {
  const id = idOf(item.number);
  return { ...item, id, shot_url: item.shot ? `/api/backlog/${id}/shot` : null };
}

/* ---------------- writing ---------------- */

/** The API adds id and shot_url; they are never stored. */
function stripApiFields(o: object): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...o };
  delete copy.id;
  delete copy.shot_url;
  return copy;
}

export function serialize(item: Item): string {
  return JSON.stringify(stripApiFields(item), null, 2) + "\n";
}

export function digest(items: Item[]): string {
  const h = createHash("sha256");
  for (const item of [...items].sort((a, b) => a.number - b.number)) {
    h.update(`${idOf(item.number)}\n${serialize(item)}\n`);
  }
  return h.digest("hex").slice(0, 16);
}

export function indexDigest(html: string | null): string | null {
  return html?.match(/<meta name="backlog-digest" content="([0-9a-f]+)">/)?.[1] ?? null;
}

interface Mutation<T> {
  changes: Changes;
  message: string;
  result: T;
}

export async function mutate<T>(
  store: Store,
  fn: (items: Item[]) => Mutation<T>,
): Promise<T> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const snap = await store.load();
    const items = parseItems(snap.itemFiles);
    const { changes, message, result } = fn(items);
    const after = parseItems({ ...snap.itemFiles, ...textChanges(changes) });
    changes["index.html"] = renderHtml(after, store.describe());
    if (!snap.hasReadme) changes["README.md"] = README;
    try {
      await store.commit(changes, message, snap.base);
      return result;
    } catch (err) {
      if (err instanceof Conflict) continue;
      throw err;
    }
  }
  throw new BacklogError("The backlog kept changing while saving. Try again.", 409);
}

/** Item-file changes as the reader would see them after the commit. */
function textChanges(changes: Changes): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [rel, value] of Object.entries(changes)) {
    if (!rel.startsWith("items/")) continue;
    out[rel.slice("items/".length)] = typeof value === "string" ? value : "";
  }
  return out;
}

function find(items: Item[], id: string): Item {
  const n = parseId(id);
  const item = items.find((i) => i.number === n);
  if (!item) throw new BacklogError("Unknown backlog item.", 404);
  return item;
}

const itemPath = (n: number) => `items/${idOf(n)}.json`;

/* ---------------- operations ---------------- */

export async function listItems(store: Store): Promise<ItemDto[]> {
  const snap = await store.load();
  const items = parseItems(snap.itemFiles);
  const hasAnything = items.length > 0 || snap.indexHtml !== null;
  if (hasAnything && indexDigest(snap.indexHtml) !== digest(items)) {
    // Items were edited outside the app (e.g. by the agent); refresh the overview.
    try {
      await store.commit(
        { "index.html": renderHtml(items, store.describe()) },
        "Backlog: rebuild index.html",
        snap.base,
      );
    } catch {
      // Best effort: a stale overview page is not worth failing the list for.
    }
  }
  return items.map(toDto);
}

export interface NewItem {
  note: string;
  scope: "page" | "elements";
  targets: Target[];
  context: ItemContext;
  screenshot: { bytes: Uint8Array; ext: "jpg" | "png" } | null;
}

export function addItem(store: Store, input: NewItem): Promise<ItemDto> {
  return mutate(store, (items) => {
    const number = Math.max(0, ...items.map((i) => i.number)) + 1;
    const rank = Math.max(0, ...items.map((i) => i.rank)) + 1;
    const ts = now();
    const shot = input.screenshot ? `shots/${idOf(number)}.${input.screenshot.ext}` : null;
    const item: Item = {
      number,
      status: "open",
      rank,
      note: input.note,
      scope: input.scope,
      targets: input.targets,
      context: input.context,
      shot,
      created_at: ts,
      updated_at: ts,
      resolution: "",
    };
    const changes: Changes = { [itemPath(number)]: serialize(item) };
    if (input.screenshot && shot) changes[shot] = input.screenshot.bytes;
    return {
      changes,
      message: `Backlog: add ${idOf(number)}: ${input.note.replace(/\s+/g, " ").slice(0, 60)}`,
      result: toDto(item),
    };
  });
}

export interface ItemPatch {
  note?: string;
  status?: Status;
  resolution?: string;
}

export function updateItem(store: Store, id: string, patch: ItemPatch): Promise<ItemDto> {
  return mutate(store, (items) => {
    const item = { ...find(items, id) };
    const ts = now();
    let verb = "edit";
    if (patch.note !== undefined) item.note = patch.note;
    if (patch.resolution !== undefined) item.resolution = patch.resolution;
    if (patch.status !== undefined && patch.status !== item.status) {
      item.status = patch.status;
      if (patch.status === "done") {
        item.done_at = ts;
        verb = "mark done";
      } else {
        delete item.done_at;
        verb = "reopen";
      }
    }
    item.updated_at = ts;
    return {
      changes: { [itemPath(item.number)]: serialize(item) },
      message: `Backlog: ${verb} ${idOf(item.number)}`,
      result: toDto(item),
    };
  });
}

export function moveItem(store: Store, id: string, before: string | null): Promise<ItemDto> {
  return mutate(store, (items) => {
    const item = { ...find(items, id) };
    const others = items.filter((i) => i.number !== item.number);
    if (before === null) {
      item.rank = (others.at(-1)?.rank ?? 0) + 1;
    } else {
      const target = find(others, before);
      const idx = others.indexOf(target);
      const prev = idx > 0 ? others[idx - 1].rank : target.rank - 2;
      item.rank = (prev + target.rank) / 2;
    }
    item.updated_at = now();
    return {
      changes: { [itemPath(item.number)]: serialize(item) },
      message: `Backlog: reorder ${idOf(item.number)}`,
      result: toDto(item),
    };
  });
}

export function deleteItem(store: Store, id: string): Promise<void> {
  return mutate(store, (items) => {
    const item = find(items, id);
    const changes: Changes = { [itemPath(item.number)]: null };
    if (item.shot) changes[item.shot] = null;
    return { changes, message: `Backlog: delete ${idOf(item.number)}`, result: undefined };
  });
}

export async function readShot(
  store: Store,
  id: string,
): Promise<{ bytes: Uint8Array; type: string } | null> {
  const name = idOf(parseId(id));
  for (const [ext, type] of [
    ["jpg", "image/jpeg"],
    ["png", "image/png"],
  ] as const) {
    const bytes = await store.readBytes(`shots/${name}.${ext}`);
    if (bytes) return { bytes, type };
  }
  return null;
}

/* ---------------- validation ---------------- */

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

export function decodeShot(dataUrl: unknown): NewItem["screenshot"] {
  if (dataUrl === null || dataUrl === undefined || dataUrl === "") return null;
  const m = typeof dataUrl === "string" ? /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl) : null;
  if (!m) throw new BacklogError("The screenshot isn't a JPEG or PNG image.", 422);
  const bytes = new Uint8Array(Buffer.from(m[2], "base64"));
  if (bytes.length > MAX_SHOT_BYTES) throw new BacklogError("The screenshot is too big.", 422);
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (!jpeg && !png) throw new BacklogError("The screenshot isn't a JPEG or PNG image.", 422);
  return { bytes, ext: jpeg ? "jpg" : "png" };
}

function cleanRect(v: unknown): Rect | undefined {
  if (!v || typeof v !== "object") return undefined;
  const r = v as Record<string, unknown>;
  const nums = [r.x, r.y, r.w, r.h].map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return undefined;
  const [x, y, w, h] = nums.map(Math.round);
  return { x, y, w, h };
}

export function cleanNote(v: unknown): string {
  const note = typeof v === "string" ? v.trim() : "";
  if (!note) throw new BacklogError("Write what should change.", 422);
  if (note.length > MAX_NOTE) throw new BacklogError(`Keep the note under ${MAX_NOTE} characters.`, 422);
  return note;
}

export function cleanFeedback(body: unknown): NewItem {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (b.scope !== "page" && b.scope !== "elements") {
    throw new BacklogError("Scope must be page or elements.", 422);
  }
  const targets = (Array.isArray(b.targets) ? b.targets : []).slice(0, MAX_TARGETS).map((t) => {
    const o = (t && typeof t === "object" ? t : {}) as Record<string, unknown>;
    const target: Target = {
      selector: str(o.selector, 500),
      tag: str(o.tag, 40),
      text: str(o.text, 300),
      label: str(o.label, 200),
    };
    const rect = cleanRect(o.rect);
    if (rect) target.rect = rect;
    return target;
  });
  const c = (b.context && typeof b.context === "object" ? b.context : {}) as Record<string, unknown>;
  const context: ItemContext = {};
  for (const key of CONTEXT_KEYS) {
    const v = str(c[key], 300).trim();
    if (v) context[key] = v;
  }
  const vp = c.viewport as Record<string, unknown> | undefined;
  if (vp && [vp.w, vp.h, vp.dpr].every((n) => Number.isFinite(Number(n)))) {
    context.viewport = { w: Number(vp.w), h: Number(vp.h), dpr: Number(vp.dpr) };
  }
  return {
    note: cleanNote(b.note),
    scope: b.scope,
    targets,
    context,
    screenshot: decodeShot(b.screenshot),
  };
}

export function cleanPatch(body: unknown): ItemPatch {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const patch: ItemPatch = {};
  if (b.note !== undefined) patch.note = cleanNote(b.note);
  if (b.status !== undefined) {
    if (b.status !== "open" && b.status !== "done") {
      throw new BacklogError("Status must be open or done.", 422);
    }
    patch.status = b.status;
  }
  if (b.resolution !== undefined) patch.resolution = str(b.resolution, MAX_RESOLUTION).trim();
  if (Object.keys(patch).length === 0) throw new BacklogError("Nothing to change.", 422);
  return patch;
}

/* ---------------- overview page ---------------- */

const esc = (s: unknown) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!,
  );

function where(c: ItemContext) {
  return [c.view, c.bu, c.resource].filter(Boolean).join(" · ");
}

export function renderHtml(items: Item[], source: Source): string {
  const sorted = sortItems(items);
  const open = sorted.filter((i) => i.status === "open").length;
  const cards = sorted
    .map((i) => {
      const id = idOf(i.number);
      const shot = i.shot
        ? `<a href="${esc(i.shot)}"><img src="${esc(i.shot)}" alt="Screenshot for ${id}" loading="lazy"></a>`
        : `<div class="noshot">No screenshot</div>`;
      const targets = i.targets
        .map((t) => `<li><code>${esc(t.selector)}</code>${t.text ? ` - ${esc(t.text)}` : ""}</li>`)
        .join("");
      return `<article class="card" data-status="${i.status}" data-rank="${i.rank}" data-created="${esc(i.created_at)}">
  <div class="shot">${shot}</div>
  <div class="body">
    <p class="meta"><span class="chip">${id}</span><span class="chip ${i.status}">${i.status === "done" ? "Done" : "Open"}</span><span>${i.scope === "page" ? "Whole page" : "Elements"}</span>${where(i.context) ? `<span>${esc(where(i.context))}</span>` : ""}<span>${esc(i.created_at)}</span></p>
    <p class="note">${esc(i.note)}</p>
    ${i.resolution ? `<p class="res">Done: ${esc(i.resolution)}</p>` : ""}
    ${targets ? `<ul class="targets">${targets}</ul>` : ""}
  </div>
</article>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="backlog-digest" content="${digest(items)}">
<title>Bench Tool feedback backlog</title>
<style>
body{margin:0;font:14px/1.5 system-ui,sans-serif;background:#0b1220;color:#dbe4f3}
main{max-width:1000px;margin:0 auto;padding:24px 16px}
h1{font-size:20px;margin:0 0 4px}
.sub{color:#8fa1bf;margin:0 0 16px}
.controls{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:16px}
select{background:#16213a;color:#dbe4f3;border:1px solid #2a3a5e;border-radius:6px;padding:4px 8px}
.card{display:grid;grid-template-columns:200px 1fr;gap:16px;background:#111a2e;border:1px solid #22314f;border-radius:10px;padding:12px;margin-bottom:12px}
.shot img{width:100%;border-radius:6px;display:block}
.noshot{height:100px;display:grid;place-items:center;border:1px dashed #2a3a5e;border-radius:6px;color:#6f81a3;font-size:12px}
.meta{display:flex;flex-wrap:wrap;gap:8px;align-items:center;color:#8fa1bf;font-size:12px;margin:0 0 6px}
.chip{background:#1d2a47;border-radius:999px;padding:1px 8px;color:#dbe4f3}
.chip.open{background:#3b2a07;color:#ffcf70}
.chip.done{background:#0f3324;color:#6be3a8}
.note{white-space:pre-wrap;margin:0 0 6px}
.res{color:#6be3a8;margin:0 0 6px}
.targets{margin:0;padding-left:18px;color:#8fa1bf;font-size:12px}
code{color:#c5d3ff}
@media (max-width:640px){.card{grid-template-columns:1fr}}
</style>
</head>
<body>
<main>
<h1>Bench Tool feedback backlog</h1>
<p class="sub">${open} open of ${sorted.length}${source.url ? ` · <a href="${esc(source.url)}" style="color:#8fb4ff">${esc(source.url)}</a>` : ""}</p>
<div class="controls">
<label>Show <select id="show"><option value="open">Open</option><option value="done">Done</option><option value="all">All</option></select></label>
<label>Sort <select id="sort"><option value="rank">Backlog order</option><option value="new">Newest first</option><option value="old">Oldest first</option></select></label>
</div>
<div id="list">
${cards || '<p class="sub">No feedback yet.</p>'}
</div>
</main>
<script>
const list=document.getElementById('list'),show=document.getElementById('show'),sort=document.getElementById('sort');
function apply(){const cards=[...list.querySelectorAll('.card')];cards.forEach(c=>c.hidden=show.value!=='all'&&c.dataset.status!==show.value);
cards.sort((a,b)=>sort.value==='rank'?a.dataset.rank-b.dataset.rank:(sort.value==='new'?-1:1)*a.dataset.created.localeCompare(b.dataset.created)).forEach(c=>list.appendChild(c));}
show.onchange=sort.onchange=apply;apply();
</script>
</body>
</html>
`;
}

export const README = `# Feedback backlog

This folder lives on the \`backlog\` branch, which never deploys. The Bench Tool app writes to it when an admin presses Shift+F12, points at part of a page and writes a note.

- \`items/FB-<n>.json\`: one file per item. The ID comes from the file name. \`status\` is \`open\` or \`done\`; \`rank\` is the backlog order (lowest first).
- \`shots/FB-<n>.jpg\`: the screenshot, with the picked parts outlined in pink.
- \`index.html\`: a generated overview. Never edit it by hand; run \`npm run backlog:render -- <folder>\` from the app checkout.

## For coding agents

Run the \`/backlog\` command in the app repo. In short:

- Work open items in rank order.
- Use \`targets[].selector\`, \`text\`, \`label\` and \`context\` (view, business unit, the open profile) to find the code.
- Fixes go to a branch from \`main\` and a pull request that a person merges, because merging deploys.
- Mark an item done on this branch, with a one-line \`resolution\` naming the PR, then re-render \`index.html\`.
- Never delete items or screenshots.
`;
