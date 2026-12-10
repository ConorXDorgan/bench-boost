import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";
import { getViewerAccess } from "@/lib/viewerAccess";
import ViewerPasswordForm from "@/components/ViewerPasswordForm";
import BacklogPanel from "@/components/BacklogPanel";
import { getBacklogStore } from "@/lib/backlog/stores";

export default async function AdminPage() {
  if (!(await getAdminSession())) redirect("/");
  const access = await getViewerAccess();

  return (
    <div className="min-h-screen bg-neutral-50">
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:py-10">
        <p className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-neutral-500">
          Admin
        </p>
        <h1 className="acn-rule text-3xl font-semibold tracking-tight text-black">Settings</h1>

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
          <section id="backlog" className="mt-8 rounded-xl border border-dashed border-neutral-300 p-6 text-sm text-neutral-600">
            <h2 className="text-base font-semibold text-black">Feedback backlog</h2>
            <p className="mt-1">
              Not set up. Set <code>BACKLOG_GITHUB_TOKEN</code> and <code>BACKLOG_REPO</code> in the App
              Service settings to turn on Shift+F12 feedback.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
