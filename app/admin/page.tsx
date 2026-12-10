import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";
import { getViewerAccess } from "@/lib/viewerAccess";
import ViewerPasswordForm from "@/components/ViewerPasswordForm";
import BacklogPanel from "@/components/BacklogPanel";
import PageHeader from "@/components/PageHeader";
import { getBacklogStore } from "@/lib/backlog/stores";

export default async function AdminPage() {
  if (!(await getAdminSession())) redirect("/");
  const access = await getViewerAccess();

  return (
    <div className="min-h-screen">
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:py-8">
        <PageHeader
          eyebrow="Admin"
          title="Settings"
          description="Manage who can see the bench, and work through feedback from the team."
        />

        <div className="mt-8 space-y-5">
          <ViewerPasswordForm
            initial={{
              enabled: !!access?.passwordHash,
              updatedAt: access?.updatedAt.toISOString() ?? null,
              updatedBy: access?.updatedBy ?? null,
            }}
          />

          {getBacklogStore() ? (
            <BacklogPanel />
          ) : (
            <section
              id="backlog"
              className="rounded-xl border border-dashed border-[color:var(--acn-line-strong)] bg-white/50 p-6 text-sm text-[color:var(--acn-ink-2)]"
            >
              <h2 className="text-base font-semibold text-[color:var(--acn-ink)]">Feedback backlog</h2>
              <p className="mt-1 leading-6">
                Not set up. Set <code className="rounded bg-[color:var(--acn-bg-2)] px-1 py-0.5 font-mono text-xs">BACKLOG_GITHUB_TOKEN</code> and{" "}
                <code className="rounded bg-[color:var(--acn-bg-2)] px-1 py-0.5 font-mono text-xs">BACKLOG_REPO</code> in the App Service
                settings to turn on Shift+F12 feedback.
              </p>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
