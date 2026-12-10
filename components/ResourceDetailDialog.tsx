"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, ExternalLink, FileText, Mail, X } from "lucide-react";
import Avatar from "@/components/Avatar";
import NotesPanel from "@/components/NotesPanel";
import StatusPill from "@/components/StatusPill";
import LevelPill from "@/components/LevelPill";
import { SkillBubbles, SkillLegend } from "@/components/SkillBubbles";
import { fmtDate, fmtShortDate, fmtText } from "@/lib/format";
import type { NoteDto, ResourceDetailDto, ResourceListDto } from "@/lib/resourceDto";

interface Props {
  /** The currently-selected resource, or null when the dialog should be closed. */
  resource: ResourceListDto | null;
  /** Called whenever the dialog closes: Esc, backdrop click, or the close button. */
  onClose: () => void;
  /** Admins only: shows the notes thread and reports the newest note after edits. */
  showNotes?: boolean;
  onNoteChange?: (eid: string, latest: NoteDto | null) => void;
}

/**
 * Person profile, built on the native `<dialog>` with `showModal()`:
 * top-layer rendering, focus trap, scroll lock and Esc-to-close for free.
 * Open/close animation is pure CSS (see `.acn-dialog` in globals.css).
 * Centred modal on desktop, bottom sheet on phones.
 */
export default function ResourceDetailDialog({
  resource,
  onClose,
  showNotes = false,
  onNoteChange,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Keep the last non-null resource so the content stays visible during the
  // close transition (the prop is already null by then).
  const [shownResource, setShownResource] = useState<ResourceListDto | null>(resource);
  const [details, setDetails] = useState<Record<string, ResourceDetailDto>>({});
  const [failedId, setFailedId] = useState<string | null>(null);

  if (resource && resource !== shownResource) setShownResource(resource);

  // Sync the native dialog's open state with the `resource` prop.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (resource) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [resource]);

  // Detail-only fields aren't in the list payload; fetch them on open.
  const resourceId = resource?.id ?? null;
  const haveDetail = resourceId != null && resourceId in details;
  useEffect(() => {
    if (!resourceId || haveDetail) return;
    const controller = new AbortController();
    fetch(`/api/resources/${encodeURIComponent(resourceId)}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<ResourceDetailDto>;
      })
      .then((data) => {
        setFailedId(null);
        setDetails((prev) => ({ ...prev, [resourceId]: data }));
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setFailedId(resourceId);
      });
    return () => controller.abort();
  }, [resourceId, haveDetail]);

  // Wire native close events (Esc, dialog.close(), etc.) back to the parent.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handler = () => onClose();
    dialog.addEventListener("close", handler);
    return () => dialog.removeEventListener("close", handler);
  }, [onClose]);

  // A click on the <dialog> itself (not its content) is a click on the backdrop.
  const handleClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) {
      dialogRef.current?.close();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClick={handleClick}
      className="acn-dialog"
      aria-labelledby="resource-detail-heading"
    >
      {shownResource && (
        <DialogContent
          resource={shownResource}
          detail={details[shownResource.id] ?? null}
          failed={failedId === shownResource.id}
          onClose={() => dialogRef.current?.close()}
          showNotes={showNotes}
          onNoteChange={onNoteChange}
        />
      )}
    </dialog>
  );
}

/* -------------------- Dialog content -------------------- */

function DialogContent({
  resource,
  detail,
  failed,
  onClose,
  showNotes,
  onNoteChange,
}: {
  resource: ResourceListDto;
  detail: ResourceDetailDto | null;
  failed: boolean;
  onClose: () => void;
  showNotes: boolean;
  onNoteChange?: (eid: string, latest: NoteDto | null) => void;
}) {
  return (
    <section className="flex max-h-[92dvh] w-screen flex-col overflow-hidden rounded-t-2xl bg-white shadow-[var(--acn-shadow-lg)] sm:max-h-[88dvh] sm:w-[min(54rem,calc(100vw-2rem))] sm:rounded-2xl">
      {/* Grab handle (phones) */}
      <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
        <span className="h-1 w-10 rounded-full bg-[color:var(--acn-line-strong)]" />
      </div>

      {/* Header */}
      <header className="border-b border-[color:var(--acn-line)] px-5 pb-4 pt-3 sm:px-6 sm:pt-5">
        <div className="flex items-start gap-3.5">
          <Avatar name={resource.fullName} size="lg" />
          <div className="min-w-0 flex-1">
            <h2
              id="resource-detail-heading"
              className="text-lg font-semibold tracking-tight text-[color:var(--acn-ink)] sm:text-xl"
            >
              {resource.fullName}
            </h2>
            <p className="mt-0.5 truncate text-xs text-[color:var(--acn-muted)]">
              {resource.eid} · {fmtText(resource.jobFamily)} · {fmtText(resource.location)}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <StatusPill bucket={resource.bucket} unknown={resource.unknown} />
              <LevelPill raw={resource.managementLevel} />
              <span className="text-xs text-[color:var(--acn-ink-2)]">
                First staffable{" "}
                <span className="font-medium tabular-nums text-[color:var(--acn-ink)]">
                  {fmtShortDate(resource.firstStaffableDate)}
                </span>
                {resource.weeksOut != null && resource.weeksOut > 0
                  ? ` · ${resource.weeksOut} week${resource.weeksOut === 1 ? "" : "s"} out`
                  : ""}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="acn-btn acn-btn-ghost acn-btn-icon -mr-2 -mt-1 shrink-0"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        <LinksRow detail={detail} failed={failed} />
      </header>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto overscroll-contain">
        <div className="grid grid-cols-1 gap-x-8 gap-y-6 px-5 py-5 text-sm sm:px-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <Section title="Skills">
            <SkillBubbles raw={resource.skills} emptyMessage="No skills recorded." />
            <div className="mt-3">
              <SkillLegend />
            </div>
            {detail ? (
              <>
                <SubList label="Earned specialisations" items={detail.specializationsEarned} />
                <SubList label="Building specialisations" items={detail.specializationsBuilding} />
                <SubList label="Aspirational specialisations" items={detail.specializationsAspirational} />
                <SubList label="Languages" items={detail.languages} />
                <SubList label="Certifications" items={detail.certifications} />
              </>
            ) : failed ? null : (
              <div className="mt-5 space-y-2" aria-hidden="true">
                <div className="acn-skeleton h-3 w-32" />
                <div className="flex gap-1.5">
                  <div className="acn-skeleton h-6 w-40 rounded-full" />
                  <div className="acn-skeleton h-6 w-48 rounded-full" />
                </div>
              </div>
            )}
          </Section>

          <Section title="Current project">
            <dl className="rounded-xl bg-[color:var(--acn-bg)] px-3.5 py-1 ring-1 ring-inset ring-[color:var(--acn-line)]">
              <KV label="Client" value={detail?.currentClient} loading={!detail && !failed} />
              <KV label="Project" value={resource.currentProject} />
              <KV
                label="Start"
                value={detail ? fmtDate(detail.currentProjectStart) : null}
                loading={!detail && !failed}
              />
              <KV label="End" value={fmtDate(resource.currentProjectEnd)} />
              <KV
                label="Roll-off confirmed"
                value={detail?.rollOffConfirmed}
                loading={!detail && !failed}
              />
            </dl>
            {detail?.currentComments && (
              <p className="mt-3 whitespace-pre-line rounded-lg border-l-2 border-[color:var(--acn-purple)] bg-[color:var(--acn-purple-50)]/60 px-3 py-2 text-xs leading-5 text-[color:var(--acn-ink-2)]">
                {detail.currentComments}
              </p>
            )}
          </Section>

          {showNotes && (
            <Section title="Notes" className="border-t border-[color:var(--acn-line)] pt-5 lg:col-span-2">
              <NotesPanel eid={resource.eid} onLatestChange={(eid, latest) => onNoteChange?.(eid, latest)} />
            </Section>
          )}
        </div>
      </div>
    </section>
  );
}

/* -------------------- Small layout pieces -------------------- */

function LinksRow({ detail, failed }: { detail: ResourceDetailDto | null; failed: boolean }) {
  if (failed) {
    return (
      <p className="mt-3 flex items-center gap-1.5 text-xs text-[color:var(--acn-danger-ink)]">
        <AlertCircle size={14} aria-hidden="true" />
        Couldn&apos;t load the full profile. Close and reopen to retry.
      </p>
    );
  }
  if (!detail) {
    return (
      <div className="mt-3.5 flex gap-2" role="status" aria-label="Loading profile">
        <div className="acn-skeleton h-[1.875rem] w-24" />
        <div className="acn-skeleton h-[1.875rem] w-32" />
      </div>
    );
  }
  return (
    <div className="mt-3.5 flex flex-wrap items-center gap-2">
      {detail.email && (
        <a href={`mailto:${detail.email}`} className="acn-btn acn-btn-secondary acn-btn-sm" title={detail.email}>
          <Mail size={14} aria-hidden="true" />
          Email
        </a>
      )}
      {detail.workdayUrl ? (
        <a
          href={detail.workdayUrl}
          target="_blank"
          rel="noreferrer"
          className="acn-btn acn-btn-secondary acn-btn-sm"
        >
          Workday profile
          <ExternalLink size={13} aria-hidden="true" />
        </a>
      ) : (
        <span className="acn-btn acn-btn-sm border-dashed border-[color:var(--acn-line-strong)] text-[color:var(--acn-faint)]" aria-disabled="true">
          No Workday link
        </span>
      )}
      <span
        className="acn-btn acn-btn-sm cursor-default border-dashed border-[color:var(--acn-line-strong)] text-[color:var(--acn-faint)]"
        title="SharePoint integration coming in a later phase"
      >
        <FileText size={14} aria-hidden="true" />
        CV (coming soon)
      </span>
      {detail.email && (
        <span className="hidden truncate text-xs text-[color:var(--acn-muted)] sm:inline">{detail.email}</span>
      )}
    </div>
  );
}

function Section({
  title,
  className = "",
  children,
}: {
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`min-w-0 ${className}`}>
      <h3 className="acn-eyebrow mb-3 text-[color:var(--acn-ink)]">{title}</h3>
      {children}
    </section>
  );
}

function KV({
  label,
  value,
  loading = false,
}: {
  label: string;
  value: string | null | undefined;
  loading?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[color:var(--acn-line)] py-2 last:border-b-0">
      <dt className="shrink-0 text-xs text-[color:var(--acn-muted)]">{label}</dt>
      <dd className="min-w-0 text-right text-[13px] font-medium text-[color:var(--acn-ink)]">
        {loading ? (
          <span className="acn-skeleton inline-block h-3 w-16 align-middle" aria-label="Loading" />
        ) : (
          <span className={value ? "" : "font-normal text-[color:var(--acn-faint)]"}>{fmtText(value)}</span>
        )}
      </dd>
    </div>
  );
}

function SubList({ label, items }: { label: string; items: string | null }) {
  if (!items) return null;
  return (
    <div className="mt-5">
      <p className="mb-2 text-xs font-medium text-[color:var(--acn-muted)]">{label}</p>
      <SkillBubbles raw={items} />
    </div>
  );
}
