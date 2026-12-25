// Drawing parts shared by the 3D scene's layers. A line is laid on the
// surface, where it shows what the data does along it, and goes on up the wall
// behind the data, where its name stands above. All positions come from the
// scene (scene.ts).
import { useEffect, useMemo } from 'react';
import { Line } from '@react-three/drei';
import * as THREE from 'three';

import type { Side } from './framing';
import { Label } from './LabelLayer';
import { HALF_Z, type Vec3, type WaterfallModel } from './model';
import { farEnd, spectrumPath, surfacePath, type Ridge } from './overlays';
import { useScene } from './scene';
import { buildGridIndex } from './surface';

/** How a line looks, and what it is called. */
interface LineStyle {
  colour: string;
  /** Without one the line stays nameless; the pointer still names it. */
  name?: string;
  /** Who gets a place first: the lowest. */
  rank?: number;
  dashed?: boolean;
  width?: number;
  opacity?: number;
}

/** From the top view there is no wall to go up. */
const isFlat = (model: WaterfallModel) => model.height < 0.01;

/** The ridges that a line at one frequency crosses. */
const moving = (ridge: Ridge) => ridge.moves;

/** Where the walls stand: behind the data, and beside it. */
const wallZ = (side: Side) => -side.z * HALF_Z;
const wallX = (model: WaterfallModel, side: Side) => -side.x * model.halfX;

/** A name above a wall, with the upright line it stands on: from `foot` on the
 *  wall up to its top. */
function OnWall({ foot, colour, name, rank = 9, dashed }: { foot: Vec3 } & LineStyle) {
  const { model } = useScene();
  const top: Vec3 = [foot[0], Math.max(foot[1], model.height), foot[2]];
  return (
    <>
      {!isFlat(model) && top[1] > foot[1] && (
        <Line
          points={[foot, top]}
          color={colour}
          lineWidth={1}
          transparent
          opacity={0.6}
          dashed={dashed}
          dashSize={0.04}
          gapSize={0.03}
        />
      )}
      {name && <Label kind="name" text={name} at={top} downTo={foot} colour={colour} rank={rank} />}
    </>
  );
}

/** A line laid on the surface (overlays.surfacePath), named at its far end.
 *  From above it is no wider than it has to be: there the colour alone says
 *  how high the ridge below it is. */
export function SurfaceLine({ segments, ...style }: { segments: Vec3[][] } & LineStyle) {
  const { side, model } = useScene();
  const { colour, name, rank = 9, dashed, opacity = 1 } = style;
  const width = isFlat(model) ? 1 : (style.width ?? 1.6);
  const end = farEnd(segments, side);
  return (
    <group>
      {segments.map((points, i) => (
        <Line
          key={i}
          points={points}
          color={colour}
          lineWidth={width}
          transparent={opacity < 1}
          opacity={opacity}
          dashed={dashed}
          dashSize={0.035}
          gapSize={0.025}
        />
      ))}
      {name &&
        end &&
        (Math.abs(end[2] - wallZ(side)) < 1e-6 ? (
          <OnWall foot={end} {...style} />
        ) : (
          <Label kind="name" text={name} at={end} colour={colour} rank={rank} />
        ))}
    </group>
  );
}

/** One frequency at all speeds. */
export function FrequencyLine({ freqHz, ...style }: { freqHz: number } & LineStyle) {
  const scene = useScene();
  const { model, side } = scene;
  const segments = useMemo(
    () => surfacePath(scene, () => freqHz, scene.ridges.filter(moving)),
    [scene, freqHz],
  );
  if (segments.length === 0) return null;
  return (
    <group>
      <SurfaceLine segments={segments} {...style} name={undefined} />
      <OnWall foot={[model.xOfFreq(freqHz), 0, wallZ(side)]} {...style} />
    </group>
  );
}

/** One speed at all frequencies: its spectrum on the surface. */
export function SpeedLine({ rpm, ...style }: { rpm: number } & LineStyle) {
  const scene = useScene();
  const { model, side } = scene;
  const { colour, width = 1.6 } = style;
  const shown = rpm >= model.rpmMin && rpm <= model.rpmMax;
  const z = model.zOfRpm(rpm);
  const points = useMemo(() => (shown ? spectrumPath(scene, z) : []), [scene, z, shown]);
  if (!shown) return null;
  // Seen from above, the name goes to the right end, clear of the axis.
  const x = isFlat(model) ? model.halfX : wallX(model, side);
  return (
    <group>
      <Line points={points} color={colour} lineWidth={width} />
      <OnWall foot={[x, 0, z]} {...style} />
    </group>
  );
}

/** A frequency band, over a speed range (all speeds by default): a strip on
 *  the surface, under the ridges that cross it, and on the wall behind it.
 *  `dashed` for zones known beforehand rather than found in this sweep. */
export function Band({
  loHz,
  hiHz,
  rpmLo,
  rpmHi,
  shade = 0.2,
  ...style
}: {
  loHz: number;
  hiHz: number;
  rpmLo?: number | null;
  rpmHi?: number | null;
  /** Opacity of the shading. */
  shade?: number;
} & LineStyle) {
  const scene = useScene();
  const { model, grid, side } = scene;
  const { colour, name, rank = 9, dashed } = style;
  const f0 = Math.max(model.freqMin, loHz);
  const f1 = Math.min(model.freqMax, hiHz);
  // At least from one row of the surface to the next.
  const row = (model.rpmMax - model.rpmMin) / grid.nRows;
  const lo = Math.max(model.rpmMin, (rpmLo ?? model.rpmMin) - row);
  const hi = Math.min(model.rpmMax, (rpmHi ?? model.rpmMax) + row);
  // Side by side, one line for each of the spectrum's inside it.
  const lines = useMemo(() => {
    if (f1 <= f0 || hi < lo) return [];
    const inside = model.freq.filter((hz) => hz > f0 && hz < f1);
    const under = scene.ridges.filter(moving);
    const within = (hz: number) => (rpm: number) => (rpm >= lo && rpm <= hi ? hz : null);
    return [f0, ...inside, f1].map((hz) => surfacePath(scene, within(hz), under, 0.004).flat());
  }, [scene, model, f0, f1, lo, hi]);
  const geometry = useMemo(() => {
    const rows = lines[0]?.length ?? 0;
    if (rows === 0) return null;
    const vertices = Array.from({ length: rows }, (_, r) => lines.flatMap((line) => line[r]));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3));
    g.setIndex(buildGridIndex(rows, lines.length));
    return g;
  }, [lines]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;

  const [first, last] = [lines[0], lines[lines.length - 1]];
  const outline = [...first, ...[...last].reverse(), first[0]];
  const [x0, x1] = [first[0][0], last[0][0]];
  const back = (side.z > 0 ? first[first.length - 1] : first[0])[2];
  const onWall = Math.abs(back - wallZ(side)) < 1e-6 && !isFlat(model);
  const middle = (x0 + x1) / 2;
  return (
    <group>
      <mesh geometry={geometry} renderOrder={2}>
        <meshBasicMaterial
          color={colour}
          transparent
          opacity={shade}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <Line
        points={outline}
        color={colour}
        lineWidth={1.1}
        transparent
        opacity={0.85}
        dashed={dashed}
        dashSize={0.04}
        gapSize={0.03}
      />
      {onWall && (
        <mesh position={[middle, model.height / 2, back]} renderOrder={1}>
          <planeGeometry args={[x1 - x0, model.height]} />
          <meshBasicMaterial
            color={colour}
            transparent
            opacity={shade * 0.8}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
      {name && (
        <Label
          kind="name"
          text={name}
          at={[middle, onWall ? model.height : 0, back]}
          downTo={onWall ? [middle, 0, back] : undefined}
          colour={colour}
          rank={rank}
        />
      )}
    </group>
  );
}
