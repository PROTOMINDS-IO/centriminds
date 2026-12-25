// The frame of the 3D waterfall. The axes run along the edges that face the
// camera, outside the data: the frequency in front, the speed at the side, the
// amplitude up the outermost corner on the left. On the two walls behind the
// data are lines at the amplitude's ticks, to read heights by. Turned round,
// the axes move to the edges that are in front then.
import { memo } from 'react';
import { Line } from '@react-three/drei';
import * as THREE from 'three';

import { useI18n } from '../../i18n';
import { niceTicks } from '../../lib/ticks';
import { useUIStore } from '../../store/uiStore';
import type { Side } from './framing';
import { ALARM_HEX, SHUTDOWN_HEX } from './heightColours';
import { Label } from './LabelLayer';
import { tickText } from './labels';
import { HALF_Z, type Vec3, type WaterfallModel } from './model';
import { useScenePalette } from './palette';

/** Length of a tick mark (world units). */
const TICK = 0.035;
/** Px between an axis and its tick labels, and its title. */
const TICK_GAP = 7;
const TITLE_GAP = { frequency: 30, speed: 48, upright: 12 };
/** Where along an axis its title goes when the middle is taken: shares of the
 *  way from there to its ends. */
const ELSEWHERE = [-0.4, 0.4, -0.7, 0.7];

export const Axes = memo(function Axes({
  model,
  side,
  top,
  narrow,
}: {
  model: WaterfallModel;
  side: Side;
  top: boolean;
  /** Whether there is little room, for fewer ticks. */
  narrow: boolean;
}) {
  const { t, fmt } = useI18n();
  const palette = useScenePalette();
  const { halfX } = model;
  // The edges that face the camera, and across from them the two walls.
  const [x, z] = [side.x * halfX, side.z * HALF_Z];

  // The first and last line stand for the ends of the range, which the
  // server's pooling leaves just outside them.
  const bin = (model.freqMax - model.freqMin) / Math.max(1, model.nBins - 1);
  const freqTicks = niceTicks(model.freqMin - bin / 2, model.freqMax + bin / 2, narrow ? 5 : 7);
  const xOf = (hz: number) => Math.max(-halfX, Math.min(halfX, model.xOfFreq(hz)));
  const oneSpeed = !(model.rpmMax > model.rpmMin);
  const rpmTicks = oneSpeed ? [] : niceTicks(model.rpmMin, model.rpmMax, narrow ? 3 : 6);

  // From above, over the flattened surface.
  const floor = top ? 0.004 : 0;

  return (
    <group>
      <Line
        points={[
          [-halfX, floor, -HALF_Z],
          [halfX, floor, -HALF_Z],
          [halfX, floor, HALF_Z],
          [-halfX, floor, HALF_Z],
          [-halfX, floor, -HALF_Z],
        ]}
        color={palette.axis}
        lineWidth={1}
      />
      <Line
        segments
        points={[
          ...freqTicks.flatMap((hz): Vec3[] => [
            [xOf(hz), 0, z],
            [xOf(hz), 0, z + side.z * TICK],
          ]),
          ...rpmTicks.flatMap((rpm): Vec3[] => [
            [x, 0, model.zOfRpm(rpm)],
            [x + side.x * TICK, 0, model.zOfRpm(rpm)],
          ]),
        ]}
        color={palette.tick}
        lineWidth={1}
      />
      {freqTicks.map((hz) => (
        <Label
          key={`f${hz}`}
          kind="tick"
          text={tickText(hz, fmt)}
          at={[xOf(hz), 0, z + side.z * TICK]}
          toward={[0, 0, side.z]}
          gap={TICK_GAP}
          rank={0}
        />
      ))}
      <Label
        kind="title"
        text={t('workspace.scene.frequencyAxis')}
        at={[0, 0, z + side.z * TICK]}
        orAt={ELSEWHERE.map((share) => [share * halfX, 0, z + side.z * TICK])}
        toward={[0, 0, side.z]}
        gap={TITLE_GAP.frequency}
        rank={0.1}
      />
      {rpmTicks.map((rpm) => (
        <Label
          key={`r${rpm}`}
          kind="tick"
          text={tickText(rpm, fmt)}
          at={[x + side.x * TICK, 0, model.zOfRpm(rpm)]}
          toward={[side.x, 0, 0]}
          gap={TICK_GAP}
          rank={0}
        />
      ))}
      <Label
        kind="title"
        text={
          oneSpeed
            ? t('workspace.scene.oneSpeedAxis', { speed: fmt.rpm(model.rpmMin) })
            : t(top ? 'units.rpm' : 'workspace.scene.speedAxis')
        }
        // From above, beside the names of the lines, there is only room for
        // the unit, over the numbers.
        {...(top
          ? { at: [x, 0, -HALF_Z], toward: [0, 0, -1], gap: TITLE_GAP.upright }
          : {
              at: [x + side.x * TICK, 0, 0],
              orAt: ELSEWHERE.map((share) => [x + side.x * TICK, 0, share * HALF_Z]),
              toward: [side.x, 0, 0],
              gap: TITLE_GAP.speed,
            })}
        rank={0.1}
      />
      {!top && <AmplitudeAxis model={model} side={side} />}
    </group>
  );
});

/** The amplitude's axis with its lines on the walls. */
function AmplitudeAxis({ model, side }: { model: WaterfallModel; side: Side }) {
  const { t, fmt } = useI18n();
  const palette = useScenePalette();
  const { halfX, height } = model;
  const [x, z] = [side.x * halfX, side.z * HALF_Z];
  // The corner furthest left as the camera sees the box.
  const corner = { x: -side.z * halfX, z: side.x * HALF_Z };
  const out: Vec3 = [-side.z, 0, side.x];
  // Log scale: the decades in range, but none in the bottom 5 % (the floor).
  const ticks =
    model.scale === 'log'
      ? [0.01, 0.1, 1, 10, 100, 1000].filter((v) => v >= model.ampOfUnit(0.05) && v <= model.maxAmp)
      : niceTicks(0, model.maxAmp, 5);
  /** Along both walls at a height, from the one side to the other. */
  const along = (y: number): Vec3[] => [
    [-x, y, z],
    [-x, y, -z],
    [-x, y, -z],
    [x, y, -z],
  ];
  const upright = (cx: number, cz: number): Vec3[] => [
    [cx, 0, cz],
    [cx, height, cz],
  ];
  return (
    <group>
      <Line
        segments
        points={[...ticks.filter((v) => v > 0).flatMap((v) => along(model.yOfAmp(v)))]}
        color={palette.axis}
        lineWidth={1}
        transparent
        opacity={palette.gridOpacity}
      />
      <Line
        segments
        points={[...along(height), ...upright(-x, z), ...upright(-x, -z), ...upright(x, -z)]}
        color={palette.axis}
        lineWidth={1}
        transparent
        opacity={palette.wallOpacity}
      />
      <Line
        segments
        points={[
          ...upright(corner.x, corner.z),
          ...ticks.flatMap((v): Vec3[] => {
            const y = model.yOfAmp(v);
            return [
              [corner.x, y, corner.z],
              [corner.x + out[0] * TICK, y, corner.z + out[2] * TICK],
            ];
          }),
        ]}
        color={palette.tick}
        lineWidth={1}
      />
      {ticks.map((v) => (
        <Label
          key={v}
          kind="tick"
          text={tickText(v, fmt)}
          at={[corner.x + out[0] * TICK, model.yOfAmp(v), corner.z + out[2] * TICK]}
          toward={out}
          gap={TICK_GAP}
          rank={0}
        />
      ))}
      <Label
        kind="title"
        text={
          model.scale === 'log'
            ? t('workspace.scene.amplitudeAxisLog')
            : t('workspace.scene.amplitudeAxis')
        }
        at={[corner.x, height, corner.z]}
        toward={[0, 1, 0]}
        gap={TITLE_GAP.upright}
        rank={0.1}
      />
    </group>
  );
}

/** Planes at the alarm and shutdown levels: seeded from the rating, adjustable
 *  in the display panel. */
export function ThresholdPlanes({ model, side }: { model: WaterfallModel; side: Side }) {
  const { t, fmt } = useI18n();
  const palette = useScenePalette();
  const show = useUIStore((s) => s.showThresholds);
  const alarm = useUIStore((s) => s.alarmMmS);
  const shutdown = useUIStore((s) => s.shutdownMmS);
  if (!show) return null;
  return (
    <group>
      <LevelPlane
        model={model}
        side={side}
        level={alarm}
        colour={ALARM_HEX}
        ink={palette.alarmText}
        label={t('workspace.scene.alarm', { value: tickText(alarm, fmt) })}
      />
      <LevelPlane
        model={model}
        side={side}
        level={shutdown}
        colour={SHUTDOWN_HEX}
        ink={palette.shutdownText}
        label={t('workspace.scene.shutdown', { value: tickText(shutdown, fmt) })}
      />
    </group>
  );
}

/** One level's plane and outline, named at the end of the back wall. A level
 *  above the highest amplitude shown sits at the top of the scale, fainter,
 *  and its label says so. */
function LevelPlane({
  model,
  side,
  level,
  colour,
  ink,
  label,
}: {
  model: WaterfallModel;
  side: Side;
  level: number;
  /** Fixed status colour of the plane. */
  colour: string;
  /** Of the label. */
  ink: string;
  label: string;
}) {
  const { t } = useI18n();
  const { halfX } = model;
  const above = level > model.maxAmp;
  const y = model.yOfAmp(level);
  return (
    <group>
      <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[2 * halfX, 2 * HALF_Z]} />
        <meshBasicMaterial
          color={colour}
          transparent
          opacity={above ? 0.04 : 0.1}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <Line
        points={[
          [-halfX, y, -HALF_Z],
          [halfX, y, -HALF_Z],
          [halfX, y, HALF_Z],
          [-halfX, y, HALF_Z],
          [-halfX, y, -HALF_Z],
        ]}
        color={colour}
        lineWidth={1}
        transparent
        opacity={above ? 0.35 : 0.7}
      />
      <Label
        kind="name"
        text={above ? t('workspace.scene.aboveData', { level: label }) : label}
        at={[side.x * halfX, y, -side.z * HALF_Z]}
        colour={colour}
        ink={ink}
        rank={1}
      />
    </group>
  );
}
