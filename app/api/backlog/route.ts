import { NextResponse } from "next/server";
import { addItem, cleanFeedback, listItems } from "@/lib/backlog/items";
import { backlogRoute, readJson } from "@/lib/backlog/route";

export function GET() {
  return backlogRoute(async (store) =>
    NextResponse.json({ items: await listItems(store), source: store.describe() }),
  );
}

export function POST(req: Request) {
  return backlogRoute(async (store) => {
    const item = await addItem(store, cleanFeedback(await readJson(req)));
    return NextResponse.json({ status: "ok", item });
  });
}
