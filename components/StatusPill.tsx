import { BUCKET_DOT, BUCKET_LABEL, BUCKET_PILL, BUCKET_PILL_UNKNOWN } from "@/lib/format";
import type { ResourceListDto } from "@/lib/resourceDto";

/** Availability pill (Available / Coming Available / Not Available). */
export default function StatusPill({
  bucket,
  unknown = false,
  label,
  className = "",
}: {
  bucket: ResourceListDto["bucket"];
  unknown?: boolean;
  /** Override the text; defaults to the bucket label. */
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
        unknown ? BUCKET_PILL_UNKNOWN : BUCKET_PILL[bucket]
      } ${className}`}
      title={unknown ? "Availability data missing from the workbook" : undefined}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${BUCKET_DOT[bucket]}`} aria-hidden="true" />
      {label ?? BUCKET_LABEL[bucket]}
    </span>
  );
}
