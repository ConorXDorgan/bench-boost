import Dashboard from "@/components/Dashboard";
import { getAdminSession } from "@/lib/auth";
import { latestNotesByEid } from "@/lib/notes";
import { loadLatestSnapshot } from "@/lib/snapshotLoader";

export default async function Page() {
  const [snapshot, admin] = await Promise.all([loadLatestSnapshot(), getAdminSession()]);

  if (!snapshot) {
    return (
      <main className="mx-auto flex min-h-[calc(100dvh-var(--acn-nav-h))] max-w-xl flex-col justify-center px-6 py-16">
        <p className="acn-eyebrow mb-2">Getting started</p>
        <h1 className="acn-rule text-2xl font-semibold tracking-tight sm:text-[1.75rem]">No snapshot loaded yet</h1>
        <p className="mt-4 text-sm leading-6 text-[color:var(--acn-ink-2)]">
          The bench is empty until a workbook is loaded. Either:
        </p>
        <ol className="mt-4 space-y-3 text-sm text-[color:var(--acn-ink-2)]">
          <li className="acn-card flex gap-3 p-4">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--acn-purple-50)] text-xs font-semibold text-[color:var(--acn-purple-700)]">
              1
            </span>
            <span className="leading-6">
              Run{" "}
              <code className="rounded bg-[color:var(--acn-bg-2)] px-1.5 py-0.5 font-mono text-xs text-[color:var(--acn-ink)]">
                npm run seed
              </code>{" "}
              to load the sample workbook, or
            </span>
          </li>
          <li className="acn-card flex gap-3 p-4">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--acn-purple-50)] text-xs font-semibold text-[color:var(--acn-purple-700)]">
              2
            </span>
            <span className="leading-6">upload a workbook from the dashboard once it&apos;s available.</span>
          </li>
        </ol>
        <p className="mt-4 text-xs text-[color:var(--acn-muted)]">Reload this page when you&apos;re done.</p>
      </main>
    );
  }

  const latestNotes = admin ? await latestNotesByEid() : {};
  return <Dashboard snapshot={snapshot} isAdmin={!!admin} latestNotes={latestNotes} />;
}
