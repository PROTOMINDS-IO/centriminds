// Export → image: the view as a picture for a mail or a document. What shows
// between the cards, cut to the diagram and at least twice as sharp as on
// screen, with the measurement's name above it and the colour scale beside it.
import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

import { useI18n } from '../../i18n';
import { COLORMAP_STOPS } from '../../lib/colormaps';
import { download } from '../../lib/download';
import type { Rect } from '../../lib/labelRows';
import { useResolvedTheme } from '../../lib/theme';
import { useSettingsStore } from '../../store/settingsStore';
import { useUIStore } from '../../store/uiStore';
import type { Insets } from './framing';
import { drawLabels } from './drawLabels';
import { legendText, legendTicks, useLegendStore } from './legend';
import { HALF_Z, type Box } from './model';
import { useScenePalette } from './palette';
import { LABEL_PX, type PlacedLabel } from './sceneLabels';

/** Around the diagram, the heading above it, and the colour scale beside it (px). */
const PAD = 20;
const HEADING = 52;
const SCALE = { width: 84, bar: 12, height: 190 };

export function ImageExport({
  title,
  subtitle,
  box,
  insets,
  labels,
  labelCanvas,
}: {
  title: string;
  subtitle: string;
  box: Box;
  insets: Insets;
  /** The labels on screen. */
  labels: RefObject<PlacedLabel[]>;
  labelCanvas: RefObject<HTMLCanvasElement | null>;
}) {
  const { t, fmt } = useI18n();
  const signal = useUIStore((s) => s.exportSignal);
  const palette = useScenePalette();
  const theme = useResolvedTheme();
  const scheme = useSettingsStore((s) => s.colormap);
  const { gl, scene, camera, size, invalidate } = useThree();
  // Only a request made while this view is open downloads: the counter
  // outlives the view, and a value seen at mount is an old request.
  const handled = useRef(signal);
  useEffect(() => {
    if (signal === handled.current) return;
    handled.current = signal;
    const view = labelCanvas.current;
    const scale = useLegendStore.getState().scale;
    if (!view || !scale) return;

    const cut = diagramIn(
      {
        left: insets.left,
        right: size.width - insets.right,
        top: insets.top,
        bottom: size.height - insets.bottom,
      },
      [...corners(box, camera, size), ...labels.current.map(({ middle }) => middle)],
    );
    const sharp = Math.max(2, gl.getPixelRatio());
    const image = document.createElement('canvas');
    image.width = Math.round((cut.right - cut.left + SCALE.width) * sharp);
    image.height = Math.round((cut.bottom - cut.top + HEADING) * sharp);
    const ctx = image.getContext('2d');
    if (!ctx) return;
    const family = getComputedStyle(view).fontFamily;

    // The scene is see-through: behind it, as on screen, the pane's colour.
    ctx.fillStyle = getComputedStyle(view.parentElement!).backgroundColor;
    ctx.fillRect(0, 0, image.width, image.height);

    // The scene once more, sharper. Its canvas is only readable right after a
    // render, and back as it was before the browser shows it again.
    const before = gl.getPixelRatio();
    gl.setPixelRatio(sharp);
    gl.render(scene, camera);
    ctx.drawImage(gl.domElement, -cut.left * sharp, (HEADING - cut.top) * sharp);
    gl.setPixelRatio(before);
    gl.render(scene, camera);
    invalidate();

    ctx.setTransform(sharp, 0, 0, sharp, -cut.left * sharp, (HEADING - cut.top) * sharp);
    drawLabels(ctx, labels.current, palette, view);

    ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
    // The heading covers what reaches up out of the diagram, and its margin.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = palette.text;
    ctx.font = `600 17px ${family}`;
    ctx.fillText(title, PAD, 30);
    ctx.fillStyle = palette.textMuted;
    ctx.font = `400 ${LABEL_PX}px ${family}`;
    ctx.fillText(subtitle, PAD, 48);

    const left = cut.right - cut.left + 6;
    const top = HEADING + Math.max(PAD, (cut.bottom - cut.top - SCALE.height) / 2);
    const colours = ctx.createLinearGradient(0, top + SCALE.height, 0, top);
    const stops = COLORMAP_STOPS[scheme][theme];
    stops.forEach((stop, i) => colours.addColorStop(i / (stops.length - 1), stop));
    ctx.fillText(t('workspace.units.mmS'), left, top - 12);
    ctx.fillStyle = colours;
    ctx.fillRect(left, top, SCALE.bar, SCALE.height);
    ctx.fillStyle = palette.text;
    ctx.textBaseline = 'middle';
    for (const tick of legendTicks(scale)) {
      const y = top + (1 - tick.t) * SCALE.height;
      ctx.fillText(legendText(tick, fmt), left + SCALE.bar + 8, y);
    }

    image.toBlob((png) => png && download(png, title, 'png'));
  }, [
    signal,
    box,
    camera,
    fmt,
    gl,
    insets,
    invalidate,
    labelCanvas,
    labels,
    palette,
    scene,
    scheme,
    size,
    subtitle,
    t,
    theme,
    title,
  ]);
  return null;
}

/** Where the corners of the box come out on the screen. */
function corners(box: Box, camera: THREE.Camera, size: { width: number; height: number }) {
  return [-box.halfX, box.halfX].flatMap((x) =>
    [0, box.height].flatMap((y) =>
      [-HALF_Z, HALF_Z].map((z) => {
        const at = new THREE.Vector3(x, y, z).project(camera);
        return { x: ((at.x + 1) / 2) * size.width, y: ((1 - at.y) / 2) * size.height };
      }),
    ),
  );
}

/** The part of the view that has the diagram in it, with a margin around the
 *  points given: all of the view when the user has moved close to it. */
function diagramIn(view: Rect, points: { x: number; y: number }[]): Rect {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return {
    left: Math.max(view.left, Math.min(...xs) - 3 * PAD),
    right: Math.min(view.right, Math.max(...xs) + 3 * PAD),
    top: Math.max(view.top, Math.min(...ys) - PAD),
    bottom: Math.min(view.bottom, Math.max(...ys) + PAD),
  };
}
