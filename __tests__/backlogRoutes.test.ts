import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const { getAdminSession } = vi.hoisted(() => ({ getAdminSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getAdminSession }));

import { GET as list, POST as add } from "@/app/api/backlog/route";
import { PATCH, DELETE } from "@/app/api/backlog/[id]/route";
import { POST as move } from "@/app/api/backlog/[id]/move/route";
import { GET as shot } from "@/app/api/backlog/[id]/shot/route";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 9]);
const json = (method: string, body: unknown) =>
  new Request("http://x/api/backlog", { method, body: JSON.stringify(body) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "backlog-routes-"));
  vi.stubEnv("BACKLOG_DIR", dir);
  vi.stubEnv("BACKLOG_GITHUB_TOKEN", "");
  vi.stubEnv("BACKLOG_REPO", "");
  getAdminSession.mockResolvedValue({ role: "admin", userId: "u", email: "a@x.com", name: "A" });
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe("/api/backlog", () => {
  it("is admin-only", async () => {
    getAdminSession.mockResolvedValue(null);
    expect((await list()).status).toBe(403);
    expect((await add(json("POST", { note: "x", scope: "page" }))).status).toBe(403);
  });

  it("is off in production without a GitHub store", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const res = await list();
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/isn't set up/);
  });

  it("adds, lists, edits, moves, serves the screenshot and deletes", async () => {
    const created = await add(
      json("POST", {
        note: "Make the toggle bigger",
        scope: "elements",
        targets: [{ selector: "#x", tag: "button", text: "Digital Core", label: "", rect: { x: 1, y: 2, w: 3, h: 4 } }],
        context: { view: "/", bu: "Digital Core" },
        screenshot: `data:image/jpeg;base64,${JPEG.toString("base64")}`,
      }),
    );
    expect(created.status).toBe(200);
    const { item } = await created.json();
    expect(item).toMatchObject({ id: "FB-1", status: "open", shot_url: "/api/backlog/FB-1/shot" });
    await add(json("POST", { note: "second", scope: "page" }));

    const listed = await (await list()).json();
    expect(listed.items.map((i: { id: string }) => i.id)).toEqual(["FB-1", "FB-2"]);
    expect(listed.source).toEqual({ kind: "local", path: dir });

    const done = await PATCH(json("PATCH", { status: "done", resolution: "Bigger" }), ctx("FB-1"));
    expect((await done.json()).item).toMatchObject({ status: "done", resolution: "Bigger" });

    expect((await move(json("POST", { before: "FB-1" }), ctx("FB-2"))).status).toBe(200);
    expect((await (await list()).json()).items.map((i: { id: string }) => i.id)).toEqual(["FB-2", "FB-1"]);

    const img = await shot(new Request("http://x"), ctx("FB-1"));
    expect(img.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await img.arrayBuffer())).toEqual(JPEG);

    expect((await DELETE(new Request("http://x"), ctx("FB-1"))).status).toBe(200);
    expect((await shot(new Request("http://x"), ctx("FB-1"))).status).toBe(404);
  });

  it("returns 422 for bad input and 404 for unknown items", async () => {
    expect((await add(json("POST", { note: "  ", scope: "page" }))).status).toBe(422);
    expect((await add(new Request("http://x", { method: "POST", body: "{nope" }))).status).toBe(422);
    expect((await PATCH(json("PATCH", {}), ctx("FB-1"))).status).toBe(422);
    expect((await PATCH(json("PATCH", { note: "x" }), ctx("FB-42"))).status).toBe(404);
    expect((await move(json("POST", { before: 3 }), ctx("FB-1"))).status).toBe(422);
  });
});
