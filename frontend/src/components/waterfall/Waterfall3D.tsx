// 3D waterfall of a speed sweep: frequency × speed × amplitude.
//
// Every layer positions itself through one WaterfallModel (see model.ts), so
// the surface, the pointer picking and all overlays agree by construction.
// The model is built in three steps, each kept until its own inputs change:
// the data (filters), the amplitude scale and the height. The layers are in
// their own modules: the surface (SurfaceMesh.tsx), the axes and level planes
// (Axes.tsx), the hover marker (HoverLayer.tsx), the camera (CameraRig.tsx),
// the analysis's layers and the user's annotations (AnalysisLayers.tsx), and
// everything that is written (LabelLayer.tsx, a flat canvas on top).
// The canvas renders on demand — only when the camera, the data or a layer
// changes — instead of 60 times a second. Where software has to draw it, it
// does without smoothed edges and with half as many rows in the surface: a
// frame then takes less than half as long. Colours come from the palette of
// the current theme (palette.ts) and every label from the dictionaries, so
// switching either redraws the scene.
import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';

import type {
  AnnotationRead,
  FrequencyRange,
  PhysicsResults,
  SpectrogramRead,
} from '../../api/types';
import { useI18n } from '../../i18n';
import { colourTable } from '../../lib/colormaps';
import { useResolvedTheme } from '../../lib/theme';
import { hasGraphicsCard } from '../../lib/webgl';
import { useSettingsStore } from '../../store/settingsStore';
import { useUIStore } from '../../store/uiStore';
import { AnalysisLayers } from './AnalysisLayers';
import { Axes, ThresholdPlanes } from './Axes';
import { CameraRig } from './CameraRig';
import { addInsets, FOV, VIEW_3D, type Insets } from './framing';
import { hoverAt, useHoverStore } from './hover';
import { HoverLayer } from './HoverLayer';
import { ImageExport } from './ImageExport';
import { LabelLayer } from './LabelLayer';
import { useLegendStore } from './legend';
import { ampScale, buildData, placeModel, TALL_BOX, WIDE_BOX } from './model';
import { ridges } from './overlays';
import { LIGHT_POSITIONS, useScenePalette } from './palette';
import { SceneContext } from './scene';
import type { Cover, PlacedLabel } from './sceneLabels';
import {
  pickSurface,
  snapToPeak,
  surfaceGrid,
  surfacePositions,
  type DrawnSurface,
} from './surface';
import { SpectrumLines, Surface } from './SurfaceMesh';
import { useSide } from './useSide';

interface Props {
  spectrogram: SpectrogramRead;
  /** The frequencies to draw; null for all of them. */
  range: FrequencyRange | null;
  physics?: PhysicsResults;
  /** The user's saved annotations. */
  annotations?: AnnotationRead[];
  /** Room covered by expanded cards; the box fills what is left. */
  insets: Insets;
  /** What lies over the view. */
  cover: Cover;
  /** The heading of the exported image: the measurement, and what it is of. */
  title?: string;
  subtitle?: string;
}

const NO_ANNOTATIONS: AnnotationRead[] = [];

/** Room (px) for what is written around the box: names above it, the axes'
 *  ticks and titles beside and below it. */
const MARGINS: Record<'wide' | 'narrow', Record<'3d' | 'top', Insets>> = {
  wide: {
    '3d': { left: 48, right: 64, top: 80, bottom: 76 },
    // On the right the colour legend.
    top: { left: 72, right: 104, top: 80, bottom: 88 },
  },
  narrow: {
    '3d': { left: 36, right: 44, top: 72, bottom: 84 },
    top: { left: 52, right: 16, top: 72, bottom: 84 },
  },
};
/** Panes narrower than this (px) have the narrow margins, and no legend. */
const NARROW = 640;

export default function Waterfall3D({
  spectrogram,
  range,
  physics,
  annotations = NO_ANNOTATIONS,
  insets,
  cover,
  title = 'waterfall',
  subtitle = '',
}: Props) {
  const { t } = useI18n();
  const labels = useRef<HTMLCanvasElement>(null);
  const card = hasGraphicsCard();
  return (
    <div className="absolute inset-0 bg-ink-900" role="img" aria-label={t('workspace.scene.label')}>
      {/* flat: no tone mapping, so the surface shows the colour scheme's
          own colours (as in the picker) and the palette's tested contrasts
          hold on screen. */}
      <Canvas
        flat
        frameloop="demand"
        dpr={card ? [1, 2] : 1}
        camera={{ position: [...VIEW_3D.position], fov: FOV }}
        gl={{ antialias: card, powerPreference: 'high-performance' }}
      >
        <Scene
          spectrogram={spectrogram}
          range={range}
          physics={physics}
          annotations={annotations}
          insets={insets}
          cover={cover}
          title={title}
          subtitle={subtitle}
          labelCanvas={labels}
        />
      </Canvas>
      <canvas ref={labels} className="pointer-events-none absolute inset-0 h-full w-full" />
    </div>
  );
}

function Scene({
  spectrogram,
  range,
  physics,
  annotations,
  insets,
  cover,
  title,
  subtitle,
  labelCanvas,
}: Required<Omit<Props, 'physics'>> &
  Pick<Props, 'physics'> & { labelCanvas: RefObject<HTMLCanvasElement | null> }) {
  const scale = useUIStore((s) => s.ampScaleMode);
  const heightScale = useUIStore((s) => s.heightScale);
  const rpmFilter = useUIStore((s) => s.rpmFilter);
  const highlightOn = useUIStore((s) => s.showThresholdHighlight);
  const alarm = useUIStore((s) => s.alarmMmS);
  const shutdown = useUIStore((s) => s.shutdownMmS);
  const viewMode = useUIStore((s) => s.viewMode);
  const spread = useSettingsStore((s) => s.colour_spread);
  const size = useThree((s) => s.size);
  const top = viewMode === 'top';
  const { halfX, height } = size.height > size.width ? TALL_BOX : WIDE_BOX;

  // Slicing and sorting the matrix is the costly step, with filling in the
  // speeds between the measured ones: only the data and the filters redo it.
  // The scale and the height are cheap on top.
  const data = useMemo(
    () => buildData(spectrogram, { rpmFilter, freqFilter: range, halfX }),
    [spectrogram, rpmFilter, range, halfX],
  );
  const grid = useMemo(() => surfaceGrid(data, hasGraphicsCard() ? 400 : 200), [data]);
  const amp = useMemo(() => ampScale(data, scale, spread), [data, scale, spread]);
  // Top view is a plan (spectrogram): flatten the surface so tall peaks do
  // not lean toward the camera; colour carries the amplitude.
  const model = useMemo(
    () => placeModel(data, amp, top ? 0.001 : height * heightScale),
    [data, amp, top, height, heightScale],
  );

  // The colour legend (outside the canvas) shows this colour scale.
  const setLegend = useLegendStore((s) => s.setScale);
  useEffect(() => {
    setLegend({ ...amp, maxAmp: data.maxAmp });
    return () => setLegend(null);
  }, [data, amp, setLegend]);

  // The levels only matter while the highlight is on: moving them with it
  // off (or seeding them as a project opens) must not recolour the surface.
  const highlight = useMemo(() => {
    const level = (mmS: number) => (mmS > data.maxAmp ? 2 : amp.unit(mmS));
    return highlightOn ? { alarm: level(alarm), shutdown: level(shutdown) } : null;
  }, [highlightOn, alarm, shutdown, amp, data]);
  const scheme = useSettingsStore((s) => s.colormap);
  const theme = useResolvedTheme();
  const colouring = useMemo(
    () => ({
      colours: colourTable(scheme, theme),
      height: model.height,
      rangeDb: amp.colourRangeDb,
      highlight,
    }),
    [scheme, theme, model.height, amp, highlight],
  );
  const positions = useMemo(() => surfacePositions(model, grid), [model, grid]);

  // Row/bin indices change with the data; a stale hover would point elsewhere.
  const setHover = useHoverStore((s) => s.setHover);
  useEffect(() => setHover(null), [data, setHover]);

  // New colours are a change on-demand rendering must see.
  const palette = useScenePalette();
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [palette, invalidate]);

  const side = useSide(top);
  const crossed = useMemo(() => ridges(physics), [physics]);
  const scene = useMemo(
    () => ({ model, grid, positions, side, ridges: crossed }),
    [model, grid, positions, side, crossed],
  );
  const box = { halfX, height: model.height };
  const narrow = size.width < NARROW;
  const margins = MARGINS[narrow ? 'narrow' : 'wide'][viewMode];
  const placed = useRef<PlacedLabel[]>([]);

  return (
    <>
      <ambientLight intensity={palette.lights.ambient} />
      <directionalLight position={LIGHT_POSITIONS.key} intensity={palette.lights.key} />
      <directionalLight position={LIGHT_POSITIONS.fill} intensity={palette.lights.fill} />
      <Surface
        nRows={grid.nRows}
        nBins={grid.nBins}
        positions={positions}
        colouring={colouring}
        lit={!top}
      />
      <Picker surface={scene} />
      <SpectrumLines surface={scene} />
      <HoverLayer surface={scene} physics={physics} />
      <CameraRig box={box} insets={addInsets(insets, margins)} />
      <LabelLayer canvasRef={labelCanvas} insets={insets} cover={cover} placedRef={placed}>
        <Axes model={model} side={side} top={top} narrow={narrow} />
        {!top && <ThresholdPlanes model={model} side={side} />}
        <SceneContext value={scene}>
          <AnalysisLayers physics={physics} annotations={annotations} />
        </SceneContext>
      </LabelLayer>
      <RedrawOnResize />
      <ImageExport
        title={title}
        subtitle={subtitle}
        box={box}
        insets={insets}
        labels={placed}
        labelCanvas={labelCanvas}
      />
    </>
  );
}

/** Resizing the canvas clears it, and on-demand rendering does not repaint by
 *  itself — request a frame after every size change. */
function RedrawOnResize() {
  const { size, invalidate } = useThree();
  useEffect(() => {
    const id = requestAnimationFrame(() => invalidate());
    return () => cancelAnimationFrame(id);
  }, [size.width, size.height, invalidate]);
  return null;
}

/* ─────────────────────────────  Picking  ──────────────────────────────── */

/** Tracks the pointer on the canvas and resolves it to the grid cell under it.
 *  Mouse: hover (not while dragging). Touch/pen: tap. At most once per frame. */
function Picker({ surface }: { surface: DrawnSurface }) {
  const { camera, gl } = useThree();
  const setHover = useHoverStore((s) => s.setHover);

  useEffect(() => {
    const el = gl.domElement;
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let frame = 0;
    let last: { x: number; y: number } | null = null;
    let down: { x: number; y: number } | null = null;

    const hitAt = (x: number, y: number) => {
      const rect = el.getBoundingClientRect();
      ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = pickSurface(surface, raycaster.ray);
      return hit && hoverAt(surface.model, snapToPeak(surface.model, hit));
    };
    const run = () => {
      frame = 0;
      if (last) setHover(hitAt(last.x, last.y));
    };
    const queue = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY };
      if (!frame) frame = requestAnimationFrame(run);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.buttons === 0) queue(e);
    };
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
      if (e.pointerType !== 'mouse') queue(e);
    };
    // While picking a point for an annotation, a click (not a drag) on the
    // surface takes its frequency and speed.
    const onUp = (e: PointerEvent) => {
      const ui = useUIStore.getState();
      const click = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5;
      down = null;
      if (!ui.picking || !click) return;
      const hit = hitAt(e.clientX, e.clientY);
      if (!hit) return;
      ui.setPicked({ freqHz: hit.freqHz, rpm: hit.rpm });
      ui.setPicking(false);
    };
    // A finger leaves with every tap: what it read stays, until the next tap
    // reads another value, or none beside the surface.
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      last = null;
      setHover(null);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [camera, gl, surface, setHover]);

  return null;
}
