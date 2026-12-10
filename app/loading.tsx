import AccentureLogoLoader from "@/components/AccentureLogoLoader";

/**
 * Route-level loading state: a faint page skeleton with the brand loader
 * on top, so the layout doesn't jump when the page arrives.
 */
export default function Loading() {
  return (
    <div className="relative mx-auto max-w-[88rem] px-4 py-8 sm:px-6 lg:py-10">
      <div aria-hidden="true" className="opacity-60">
        <div className="acn-skeleton h-3 w-40" />
        <div className="acn-skeleton mt-3 h-7 w-72" />
        <div className="acn-skeleton mt-4 h-3 w-96 max-w-full" />
        <div className="mt-8 grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="acn-skeleton h-20" />
          ))}
        </div>
        <div className="acn-skeleton mt-6 h-12" />
        <div className="mt-3 space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="acn-skeleton h-11" />
          ))}
        </div>
      </div>
      <div className="absolute inset-0 flex items-start justify-center pt-24">
        <div className="acn-card bg-white/95 shadow-[var(--acn-shadow-md)] backdrop-blur">
          <AccentureLogoLoader
            label="Loading bench data"
            hint="Fetching the latest snapshot. This usually takes a few seconds."
          />
        </div>
      </div>
    </div>
  );
}
