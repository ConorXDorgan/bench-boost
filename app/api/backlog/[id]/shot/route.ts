import { NextResponse } from "next/server";
import { readShot } from "@/lib/backlog/items";
import { backlogRoute } from "@/lib/backlog/route";

export function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return backlogRoute(async (store) => {
    const { id } = await params;
    const shot = await readShot(store, id);
    if (!shot) return NextResponse.json({ error: "No screenshot" }, { status: 404 });
    return new Response(Buffer.from(shot.bytes), {
      headers: { "Content-Type": shot.type, "Cache-Control": "private, max-age=86400" },
    });
  });
}
