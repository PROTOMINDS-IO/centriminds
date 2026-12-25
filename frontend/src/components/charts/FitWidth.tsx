import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

/** Draws a chart for the width there is, so that its text keeps its size. */
export default function FitWidth({ children }: { children: (width: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([box]) => setWidth(Math.round(box.contentRect.width)));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref}>{width > 0 && children(width)}</div>;
}
