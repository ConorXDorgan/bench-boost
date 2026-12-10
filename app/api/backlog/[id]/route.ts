import { NextResponse } from "next/server";
import { cleanPatch, deleteItem, updateItem } from "@/lib/backlog/items";
import { backlogRoute, readJson } from "@/lib/backlog/route";

type Ctx = { params: Promise<{ id: string }> };

export function PATCH(req: Request, { params }: Ctx) {
  return backlogRoute(async (store) => {
    const { id } = await params;
    const item = await updateItem(store, id, cleanPatch(await readJson(req)));
    return NextResponse.json({ status: "ok", item });
  });
}

export function DELETE(_req: Request, { params }: Ctx) {
  return backlogRoute(async (store) => {
    const { id } = await params;
    await deleteItem(store, id);
    return NextResponse.json({ status: "deleted" });
  });
}
