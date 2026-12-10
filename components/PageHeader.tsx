/**
 * Standard page heading: eyebrow, title with the purple rule, optional
 * description and right-aligned actions. Used on every signed-in page.
 */
export default function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className = "",
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={`flex flex-wrap items-end justify-between gap-x-6 gap-y-4 ${className}`}>
      <div className="min-w-0">
        {eyebrow && <p className="acn-eyebrow mb-2">{eyebrow}</p>}
        <h1 className="acn-rule text-2xl font-semibold tracking-tight text-[color:var(--acn-ink)] sm:text-[1.75rem]">
          {title}
        </h1>
        {description && (
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[color:var(--acn-ink-2)]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-start gap-2">{actions}</div>}
    </header>
  );
}
