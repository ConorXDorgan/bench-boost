import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  addItem,
  cleanFeedback,
  cleanPatch,
  Conflict,
  decodeShot,
  deleteItem,
  digest,
  indexDigest,
  listItems,
  moveItem,
  parseItems,
  readShot,
  renderHtml,
  updateItem,
  type NewItem,
  type RawSnapshot,
  type Store,
} from "@/lib/backlog/items";
import { GitHubStore, LocalStore } from "@/lib/backlog/stores";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
const dataUrl = (type: string, bytes: Uint8Array) =>
  `data:image/${type};base64,${Buffer.from(bytes).toString("base64")}`;

const input = (note: string, extra: Partial<NewItem> = {}): NewItem => ({
  note,
  scope: "page",
  targets: [],
  context: {},
  screenshot: null,
  ...extra,
});

let dir: string;
let store: LocalStore;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "backlog-"));
  store = new LocalStore(dir);
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const readItem = async (id: string) =>
  JSON.parse(await readFile(path.join(dir, "items", `${id}.json`), "utf-8"));

describe("backlog operations (local store)", () => {
  it("numbers and ranks new items after the highest existing ones", async () => {
    const a = await addItem(store, input("first"));
    const b = await addItem(store, input("second", { screenshot: { bytes: JPEG, ext: "jpg" } }));
    expect([a.id, a.rank, b.id, b.rank]).toEqual(["FB-1", 1, "FB-2", 2]);
    expect(b.shot).toBe("shots/FB-2.jpg");
    expect(b.shot_url).toBe("/api/backlog/FB-2/shot");
    expect(new Uint8Array(await readFile(path.join(dir, "shots/FB-2.jpg")))).toEqual(JPEG);
  });

  it("writes pretty JSON without id or shot_url, plus README and index", async () => {
    await addItem(store, input("first"));
    const text = await readFile(path.join(dir, "items/FB-1.json"), "utf-8");
    expect(text.endsWith("}\n")).toBe(true);
    expect(text).toContain('\n  "note": "first"');
    expect(JSON.parse(text)).not.toHaveProperty("id");
    expect(JSON.parse(text)).not.toHaveProperty("shot_url");
    expect(await readdir(dir)).toEqual(expect.arrayContaining(["README.md", "index.html"]));
  });

  it("never reuses a number while the highest item exists", async () => {
    await addItem(store, input("a"));
    await addItem(store, input("b"));
    await deleteItem(store, "FB-1");
    expect((await addItem(store, input("c"))).id).toBe("FB-3");
  });

  it("marks done with done_at, and reopening removes it", async () => {
    await addItem(store, input("a"));
    const done = await updateItem(store, "FB-1", { status: "done", resolution: "Fixed it" });
    expect(done.status).toBe("done");
    expect(done.done_at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    const reopened = await updateItem(store, "FB-1", { status: "open" });
    expect(reopened.done_at).toBeUndefined();
    expect((await readItem("FB-1")).resolution).toBe("Fixed it");
  });

  it("moves with midpoint ranks, rewriting only the moved item", async () => {
    for (const n of ["a", "b", "c"]) await addItem(store, input(n));
    await moveItem(store, "FB-3", "FB-1");
    expect((await listItems(store)).map((i) => i.id)).toEqual(["FB-3", "FB-1", "FB-2"]);
    expect((await readItem("FB-3")).rank).toBe(0);
    expect((await readItem("FB-1")).rank).toBe(1);
    await moveItem(store, "FB-3", "FB-2");
    expect((await readItem("FB-3")).rank).toBe(1.5);
    await moveItem(store, "FB-1", null);
    expect((await listItems(store)).map((i) => i.id)).toEqual(["FB-3", "FB-2", "FB-1"]);
  });

  it("deletes the item and its screenshot", async () => {
    await addItem(store, input("a", { screenshot: { bytes: PNG, ext: "png" } }));
    expect((await readShot(store, "FB-1"))?.type).toBe("image/png");
    await deleteItem(store, "FB-1");
    expect(await listItems(store)).toEqual([]);
    expect(await readShot(store, "FB-1")).toBeNull();
  });

  it("404s for unknown or malformed IDs", async () => {
    await expect(updateItem(store, "FB-9", { note: "x" })).rejects.toMatchObject({ status: 404 });
    await expect(readShot(store, "../etc")).rejects.toMatchObject({ status: 404 });
  });

  it("rebuilds a stale index.html when items were edited outside the app", async () => {
    await addItem(store, input("a"));
    const item = await readItem("FB-1");
    await writeFile(
      path.join(dir, "items/FB-1.json"),
      JSON.stringify({ ...item, status: "done" }, null, 2) + "\n",
    );
    await listItems(store);
    const html = await readFile(path.join(dir, "index.html"), "utf-8");
    expect(indexDigest(html)).toBe(digest(parseItems({ "FB-1.json": JSON.stringify({ ...item, status: "done" }) })));
  });
});

describe("reader", () => {
  it("skips broken and unrelated files and fills defaults from the file name", () => {
    const items = parseItems({
      "FB-2.json": "{not json",
      "notes.txt": "x",
      "FB-3.json": JSON.stringify({ note: "no rank or status" }),
      "FB-1.json": JSON.stringify({ number: 99, rank: 5, status: "done", note: "n" }),
    });
    expect(items.map((i) => [i.number, i.rank, i.status])).toEqual([
      [3, 3, "open"],
      [1, 5, "done"],
    ]);
  });
});

describe("overview page", () => {
  it("escapes user text and carries the digest", () => {
    const items = parseItems({
      "FB-1.json": JSON.stringify({ note: '<script>alert("x")</script>', status: "open", rank: 1 }),
    });
    const html = renderHtml(items, { kind: "local", path: "/x" });
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)");
    expect(indexDigest(html)).toBe(digest(items));
    expect(html).toContain("1 open of 1");
  });
});

describe("validation", () => {
  it("accepts JPEG and PNG data URLs by magic bytes", () => {
    expect(decodeShot(dataUrl("jpeg", JPEG))?.ext).toBe("jpg");
    expect(decodeShot(dataUrl("png", PNG))?.ext).toBe("png");
    expect(decodeShot(null)).toBeNull();
    expect(() => decodeShot(dataUrl("jpeg", new Uint8Array([1, 2, 3])))).toThrow(/JPEG or PNG/);
    expect(() => decodeShot("data:image/gif;base64,AAAA")).toThrow(/JPEG or PNG/);
    expect(() => decodeShot(dataUrl("jpeg", new Uint8Array(3_000_001).fill(0xff)))).toThrow(/too big/);
  });

  it("trims and caps fields, rounds rects and drops unknown context keys", () => {
    const clean = cleanFeedback({
      note: "  fix this  ",
      scope: "elements",
      targets: [{ selector: "x".repeat(600), tag: "div", text: "t", label: "", rect: { x: 1.6, y: 2.4, w: 3, h: 4 } }],
      context: { view: "/", bu: "Digital Core", secret: "drop me", viewport: { w: 1440, h: 900, dpr: 2 } },
      screenshot: null,
    });
    expect(clean.note).toBe("fix this");
    expect(clean.targets[0].selector).toHaveLength(500);
    expect(clean.targets[0].rect).toEqual({ x: 2, y: 2, w: 3, h: 4 });
    expect(clean.context).toEqual({ view: "/", bu: "Digital Core", viewport: { w: 1440, h: 900, dpr: 2 } });
  });

  it("rejects empty notes, long notes, bad scopes and bad patches", () => {
    expect(() => cleanFeedback({ note: " ", scope: "page" })).toThrow();
    expect(() => cleanFeedback({ note: "x".repeat(5001), scope: "page" })).toThrow();
    expect(() => cleanFeedback({ note: "x", scope: "everything" })).toThrow();
    expect(() => cleanPatch({})).toThrow(/Nothing/);
    expect(() => cleanPatch({ status: "wontfix" })).toThrow(/open or done/);
    expect(cleanPatch({ resolution: "r".repeat(3000) }).resolution).toHaveLength(2000);
  });
});

/* ---------------- GitHub store ---------------- */

interface Call {
  method: string;
  url: string;
  body: Record<string, unknown> | undefined;
}

function mockGitHub(opts: { head: string | null; refStatus?: number[] }) {
  const calls: Call[] = [];
  const refStatus = [...(opts.refStatus ?? [200])];
  let blob = 0;
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body });
    const json = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
    if (url.endsWith("/graphql")) {
      return json({
        data: {
          repository: {
            ref: opts.head ? { target: { oid: opts.head } } : null,
            items: null,
            index: null,
            readme: opts.head ? { oid: "r" } : null,
          },
        },
      });
    }
    if (url.includes("/git/commits/")) return json({ tree: { sha: "base-tree" } });
    if (url.endsWith("/git/blobs")) return json({ sha: `blob-${++blob}` });
    if (url.endsWith("/git/trees")) return json({ sha: "new-tree" });
    if (url.endsWith("/git/commits")) return json({ sha: "new-commit" });
    if (url.includes("/git/refs")) return json({}, refStatus.shift() ?? 200);
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return calls;
}

describe("GitHubStore", () => {
  afterEach(() => vi.unstubAllGlobals());
  const gh = () => new GitHubStore("tok", "me/repo", "backlog", "backlog");

  it("saves an item as exactly one commit on top of the branch head", async () => {
    const calls = mockGitHub({ head: "head-1" });
    await addItem(gh(), input("from github", { screenshot: { bytes: JPEG, ext: "jpg" } }));

    const commits = calls.filter((c) => c.method === "POST" && c.url.endsWith("/git/commits"));
    expect(commits).toHaveLength(1);
    expect(commits[0].body).toMatchObject({ parents: ["head-1"], tree: "new-tree" });
    expect(commits[0].body!.message).toBe("Backlog: add FB-1: from github");

    const tree = calls.find((c) => c.url.endsWith("/git/trees"))!.body!;
    expect(tree.base_tree).toBe("base-tree");
    expect((tree.tree as { path: string }[]).map((e) => e.path).sort()).toEqual([
      "backlog/index.html",
      "backlog/items/FB-1.json",
      "backlog/shots/FB-1.jpg",
    ]);

    const ref = calls.find((c) => c.url.includes("/git/refs"))!;
    expect(ref.method).toBe("PATCH");
    expect(ref.url).toContain("/git/refs/heads/backlog");
    expect(ref.body).toEqual({ sha: "new-commit", force: false });
  });

  it("creates the branch as an orphan on the first save", async () => {
    const calls = mockGitHub({ head: null });
    await addItem(gh(), input("first ever"));
    const commit = calls.find((c) => c.method === "POST" && c.url.endsWith("/git/commits"))!;
    expect(commit.body!.parents).toEqual([]);
    const tree = calls.find((c) => c.url.endsWith("/git/trees"))!.body!;
    expect(tree).not.toHaveProperty("base_tree");
    const paths = (tree.tree as { path: string }[]).map((e) => e.path);
    expect(paths).toContain("backlog/README.md");
    const ref = calls.find((c) => c.url.includes("/git/refs"))!;
    expect(ref).toMatchObject({ method: "POST", body: { ref: "refs/heads/backlog", sha: "new-commit" } });
  });

  it("reloads and retries when the branch moved, then gives up with 409", async () => {
    const calls = mockGitHub({ head: "h", refStatus: [422, 200] });
    await addItem(gh(), input("retry"));
    expect(calls.filter((c) => c.url.endsWith("/graphql"))).toHaveLength(2);

    mockGitHub({ head: "h", refStatus: [422, 422, 422, 422] });
    await expect(addItem(gh(), input("never"))).rejects.toMatchObject({ status: 409 });
  });

  it("maps GitHub failures to 502", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 401 })));
    await expect(listItems(gh())).rejects.toMatchObject({ status: 502 });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    await expect(listItems(gh())).rejects.toMatchObject({ status: 502 });
  });
});

describe("Conflict", () => {
  it("is retried by mutate for any store", async () => {
    let commits = 0;
    const flaky: Store = {
      load: async (): Promise<RawSnapshot> => ({ base: "b", itemFiles: {}, indexHtml: null, hasReadme: true }),
      commit: async () => {
        if (++commits < 3) throw new Conflict();
      },
      readBytes: async () => null,
      describe: () => ({ kind: "local", path: "/x" }),
    };
    expect((await addItem(flaky, input("x"))).id).toBe("FB-1");
    expect(commits).toBe(3);
  });
});
