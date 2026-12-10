import SkillsSearch from "@/components/SkillsSearch";
import { getAdminSession } from "@/lib/auth";
import { loadLatestSnapshot } from "@/lib/snapshotLoader";

export default async function SkillsPage() {
  const [snapshot, admin] = await Promise.all([loadLatestSnapshot(), getAdminSession()]);

  if (!snapshot) {
    return (
      <main className="mx-auto flex min-h-[calc(100dvh-var(--acn-nav-h))] max-w-xl flex-col justify-center px-6 py-16">
        <p className="acn-eyebrow mb-2">Skills search</p>
        <h1 className="acn-rule text-2xl font-semibold tracking-tight sm:text-[1.75rem]">No snapshot loaded yet</h1>
        <p className="mt-4 text-sm leading-6 text-[color:var(--acn-ink-2)]">
          Skills are gathered from the people in the latest snapshot. Load one from the Bench page
          first.
        </p>
      </main>
    );
  }

  return <SkillsSearch snapshot={snapshot} isAdmin={!!admin} />;
}
