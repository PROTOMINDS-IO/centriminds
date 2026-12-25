// Draws the names and numbers of the 3D view, once sceneLabels.ts has placed
// them: over the view (LabelLayer.tsx) and into its picture (ImageExport.tsx).
import type { ScenePalette } from './palette';
import { LABEL_PX, type PlacedLabel, type SceneLabel } from './sceneLabels';

export const fontOf = ({ kind }: SceneLabel, element: Element) =>
  `${kind === 'name' ? 500 : 400} ${LABEL_PX}px ${getComputedStyle(element).fontFamily}`;

/** Draws the labels where they were placed, in the font of `element`. */
export function drawLabels(
  ctx: CanvasRenderingContext2D,
  placed: PlacedLabel[],
  palette: ScenePalette,
  element: Element,
) {
  ctx.lineWidth = 1;
  for (const { line, colour } of placed) {
    if (!line) continue;
    ctx.strokeStyle = colour ?? palette.tick;
    ctx.beginPath();
    ctx.moveTo(line.from.x, line.from.y);
    ctx.lineTo(line.to.x, line.to.y);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.halo;
  for (const label of placed) {
    ctx.font = fontOf(label, element);
    ctx.fillStyle = label.ink ?? (label.kind === 'title' ? palette.textMuted : palette.text);
    ctx.strokeText(label.text, label.middle.x, label.middle.y);
    ctx.fillText(label.text, label.middle.x, label.middle.y);
  }
}
