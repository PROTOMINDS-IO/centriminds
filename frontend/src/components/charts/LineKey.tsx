/** The key of a measurement's line in the charts: solid for the one that is
 *  looked at, dashed and in another colour for an earlier one beside it. */
export default function LineKey({
  earlier = false,
  className = '',
}: {
  earlier?: boolean;
  className?: string;
}) {
  return (
    <svg width={16} height={4} aria-hidden className={`shrink-0 ${className}`}>
      <line
        x1={0}
        x2={16}
        y1={2}
        y2={2}
        strokeWidth={2}
        strokeDasharray={earlier ? '5 3' : undefined}
        className={earlier ? 'stroke-earlier' : 'stroke-accent-400'}
      />
    </svg>
  );
}
