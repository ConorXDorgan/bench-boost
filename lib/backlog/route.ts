import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { BacklogError, type Store } from "@/lib/backlog/items";
import { getBacklogStore } from "@/lib/backlog/stores";

export async function backlogRoute(fn: (store: Store) => Promise<Response>): Promise<Response> {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Admins only" }, { status: 403 });
  }
  const store = getBacklogStore();
  if (!store) {
    return NextResponse.json(
      { error: "The feedback backlog isn't set up. Set BACKLOG_GITHUB_TOKEN and BACKLOG_REPO." },
      { status: 503 },
    );
  }
  try {
    return await fn(store);
  } catch (err) {
    if (err instanceof BacklogError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new BacklogError("Expected a JSON body.", 422);
  }
}
