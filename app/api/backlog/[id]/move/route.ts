import { NextResponse } from "next/server";
import { BacklogError, moveItem } from "@/lib/backlog/items";
import { backlogRoute, readJson } from "@/lib/backlog/route";

export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return backlogRoute(async (store) => {
    const { id } = await params;
    const { before } = ((await readJson(req)) ?? {}) as { before?: unknown };
    if (before !== null && typeof before !== "string") {
      throw new BacklogError("before must be an item ID or null.", 422);
    }
    const item = await moveItem(store, id, before);
    return NextResponse.json({ status: "ok", item });
  });
}
