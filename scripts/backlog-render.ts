// Rebuilds index.html in a local backlog folder: npm run backlog:render -- <folder>
import path from "node:path";
import { parseItems, renderHtml } from "@/lib/backlog/items";
import { LocalStore } from "@/lib/backlog/stores";

async function main() {
  const dir = path.resolve(process.argv[2] ?? "backlog");
  const store = new LocalStore(dir);
  const snap = await store.load();
  const items = parseItems(snap.itemFiles);
  await store.commit({ "index.html": renderHtml(items, { kind: "local", path: dir }) });
  console.log(`Rendered ${items.length} item(s) to ${path.join(dir, "index.html")}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
