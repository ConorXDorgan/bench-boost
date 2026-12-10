/** The purple chevron brand mark, drawn as a stroke so it scales cleanly. */
export default function BrandMark({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={`text-[color:var(--acn-purple)] ${className}`}
    >
      <path
        d="M 28 18 L 78 50 L 28 82"
        stroke="currentColor"
        strokeWidth="14"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}
