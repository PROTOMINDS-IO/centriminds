import { FONT_SIZE, type PlacedLabel } from './plot';

/** Labels placed by `placeLabels`, each beside a hairline that stands on what it
 *  names. */
export default function ChartLabels({ labels }: { labels: PlacedLabel[] }) {
  return (
    <g>
      {labels.map(({ x, y, at }, i) => (
        <line
          key={i}
          x1={x}
          x2={x}
          y1={y - 2}
          y2={at.y - FONT_SIZE + 2}
          className="stroke-ink-500"
        />
      ))}
      {labels.map(({ text, at }, i) => (
        <text
          key={i}
          {...at}
          textAnchor="middle"
          fontSize={FONT_SIZE}
          // The halo keeps the text readable over lines and colours.
          strokeWidth={3}
          className="fill-ink-100 stroke-ink-800 [paint-order:stroke]"
        >
          {text}
        </text>
      ))}
    </g>
  );
}
