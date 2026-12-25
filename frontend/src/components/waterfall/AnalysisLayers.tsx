// What the analysis and the user add to the 3D waterfall, each behind its
// toggle in the display panel: order lines laid on the surface, resonance
// zones, speed-independent lines, structural modes, the strongest peak per
// component order, and the user's saved annotations.
import { memo, useMemo } from 'react';

import type { AnnotationRead, AttributedPeak, PhysicsResults } from '../../api/types';
import { useI18n } from '../../i18n';
import { structuralModeName } from '../../lib/machineName';
import {
  isWeakMatch,
  lineLabel,
  sourceColour,
  sourceLabel,
  type Components,
} from '../../lib/sources';
import { useResolvedTheme } from '../../lib/theme';
import { useUIStore } from '../../store/uiStore';
import { Label } from './LabelLayer';
import { hzText } from './labels';
import type { Vec3 } from './model';
import {
  carries,
  lineFreqAt,
  linesShown,
  strengthOf,
  surfacePath,
  userOrderFreq,
  zoneShown,
} from './overlays';
import { annotationColour, useScenePalette } from './palette';
import { useScene } from './scene';
import { Band, FrequencyLine, SpeedLine, SurfaceLine } from './sceneParts';
import { heightAt } from './surface';

interface LayerProps {
  physics?: PhysicsResults;
}

/** Who gets a place for their name first when there is not enough for all. */
const RANK = {
  annotation: 2,
  zone: 3,
  orderLine: 4,
  knownZone: 5,
  mode: 6,
  stationary: 7,
  peak: 8,
};

/** A frequency range as "62–78 Hz". */
function rangeText(lo: number, hi: number, fmt: ReturnType<typeof useI18n>['fmt']) {
  return `${fmt.number(lo, 0)}–${fmt.number(hi, 0)}\u00a0Hz`;
}

export const AnalysisLayers = memo(function AnalysisLayers({
  annotations,
  ...props
}: LayerProps & { annotations: AnnotationRead[] }) {
  return (
    <group>
      <Zones {...props} />
      <StationaryLines {...props} />
      <StructuralModes {...props} />
      <OrderLines {...props} />
      <SourcePeaks {...props} />
      <UserAnnotations {...props} annotations={annotations} />
    </group>
  );
});

/** The most order lines that are named. */
const NAMED = 8;

/** Order lines of the shown orders, laid on the surface. Every line is drawn,
 *  but in full only what carries vibration, and the mains; the others are
 *  thinner and fainter. As on a hand-marked waterfall only the main lines are
 *  named, the strongest first, and always the mains' first order; the pointer
 *  names any line. */
function OrderLines({ physics }: LayerProps) {
  const i18n = useI18n();
  const theme = useResolvedTheme();
  const scene = useScene();
  const show = useUIStore((s) => s.showOrderLines);
  const maxOrder = useUIStore((s) => s.maxLineOrder);
  const hidden = useUIStore((s) => s.hiddenSourceIds);
  const components: Components = useMemo(() => physics?.machine?.components ?? [], [physics]);
  const drawn = useMemo(() => {
    if (!show) return [];
    const lines = linesShown(physics?.order_lines ?? [], maxOrder, hidden)
      .map((line) => ({ line, strength: strengthOf(line, physics?.stationary_lines) }))
      .sort((a, b) => b.strength - a.strength);
    const strongest = lines[0]?.strength ?? 0;
    return lines.map(({ line, strength }, place) => {
      const mains = line.kind === 'electrical';
      const strong = carries(strength, strongest);
      const named = (strong && place < NAMED) || (mains && line.members[0].order === 1);
      return {
        line,
        segments: surfacePath(
          scene,
          (rpm) => lineFreqAt(line, rpm),
          scene.ridges.filter((ridge) => ridge.strength > strength),
        ),
        strong: strong || mains,
        // The strongest line gets its name's place first.
        rank: named ? place / lines.length : null,
      };
    });
  }, [show, physics, maxOrder, hidden, scene]);

  return (
    <group>
      {drawn.map(({ line, segments, strong, rank }) => {
        const lead = line.members.find((m) => !hidden.includes(m.component)) ?? line.members[0];
        return (
          <SurfaceLine
            key={line.id}
            segments={segments}
            colour={sourceColour(lead.component, components, theme)}
            dashed={line.kind === 'electrical'}
            width={strong ? 1.6 : 1}
            opacity={strong ? 1 : 0.45}
            name={rank === null ? undefined : lineLabel(line, components, i18n)}
            rank={RANK.orderLine + (rank ?? 0)}
          />
        );
      })}
    </group>
  );
}

/** Suggested resonance zones (by the filter) and the profile's known ones. */
function Zones({ physics }: LayerProps) {
  const { t, fmt } = useI18n();
  const palette = useScenePalette();
  const show = useUIStore((s) => s.showZones);
  const filter = useUIStore((s) => s.zoneFilter);
  if (!show || !physics) return null;
  const range = (z: { lo_hz: number; hi_hz: number }) => rangeText(z.lo_hz, z.hi_hz, fmt);
  return (
    <group>
      {(physics.resonance_zones ?? [])
        .filter((z) => zoneShown(z, filter))
        .map((z) => (
          <Band
            key={`zone-${z.lo_hz}-${z.hi_hz}`}
            loHz={z.lo_hz}
            hiHz={z.hi_hz}
            colour={palette.band}
            name={t('workspace.scene.zone', { range: range(z) })}
            rank={RANK.zone}
          />
        ))}
      {(physics.known_zones ?? []).map((z) => (
        <Band
          key={`known-${z.lo_hz}-${z.hi_hz}`}
          loHz={z.lo_hz}
          hiHz={z.hi_hz}
          colour={palette.band}
          shade={0.1}
          dashed
          name={t('workspace.scene.knownZone', { label: z.label, range: range(z) })}
          rank={RANK.knownZone}
        />
      ))}
    </group>
  );
}

/** Speed-independent lines: the mains dashed in the neutral colour (unless
 *  the order lines draw it), the unexplained in their own colour. */
function StationaryLines({ physics }: LayerProps) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const theme = useResolvedTheme();
  const palette = useScenePalette();
  const show = useUIStore((s) => s.showStationary);
  const linesOn = useUIStore((s) => s.showOrderLines);
  if (!show || !physics) return null;
  const components = physics.machine?.components ?? [];
  return (
    <group>
      {(physics.stationary_lines ?? [])
        // Structural lines are the modes' lines, and the mains is an order
        // line of its own while those show.
        .filter((s) => s.kind !== 'structural' && !(s.kind === 'electrical' && linesOn))
        .map((s) => {
          const frequency = hzText(Number(s.freq_hz.toPrecision(4)), fmt);
          const electrical = s.kind === 'electrical';
          return (
            <FrequencyLine
              key={`st-${s.freq_hz}`}
              freqHz={s.freq_hz}
              dashed={electrical}
              colour={electrical ? sourceColour(s.source, components, theme) : palette.stationary}
              name={
                electrical
                  ? t('workspace.scene.electrical', {
                      name: sourceLabel(s.source, components, i18n),
                      frequency,
                    })
                  : t('workspace.scene.stationary', { frequency })
              }
              rank={RANK.stationary}
            />
          );
        })}
    </group>
  );
}

function StructuralModes({ physics }: LayerProps) {
  const i18n = useI18n();
  const { t, fmt } = i18n;
  const palette = useScenePalette();
  const show = useUIStore((s) => s.showStructuralModes);
  if (!show || !physics) return null;
  return (
    <group>
      {physics.structural_modes?.map((m) => (
        <FrequencyLine
          key={m.name}
          freqHz={m.freq_hz}
          colour={palette.mode}
          name={t('workspace.scene.mode', {
            // The kind of mode only: the frequency tells them apart.
            name: structuralModeName(m.name.split(',')[0], i18n),
            frequency: hzText(Number(m.freq_hz.toPrecision(4)), fmt),
          })}
          rank={RANK.mode}
        />
      ))}
    </group>
  );
}

/** The loudest peak of each component order, without the weak matches,
 *  loudest first and at most 12, so the labels stay readable. */
function strongestPerSource(peaks: AttributedPeak[]): AttributedPeak[] {
  const best = new Map<string, AttributedPeak>();
  for (const p of peaks) {
    if (isWeakMatch(p)) continue;
    const key = `${p.source_id}#${p.harmonic}`;
    const cur = best.get(key);
    if (!cur || p.amplitude > cur.amplitude) best.set(key, p);
  }
  return [...best.values()].sort((a, b) => b.amplitude - a.amplitude).slice(0, 12);
}

function SourcePeaks({ physics }: LayerProps) {
  const i18n = useI18n();
  const { model } = useScene();
  const { t } = i18n;
  const theme = useResolvedTheme();
  const show = useUIStore((s) => s.showPeaks);
  const hidden = useUIStore((s) => s.hiddenSourceIds);
  const peaks = useMemo(() => strongestPerSource(physics?.peaks ?? []), [physics]);
  if (!show || !physics) return null;
  const components = physics.machine?.components ?? [];
  return (
    <group>
      {peaks
        .filter(
          (p) =>
            !hidden.includes(p.source_id!) &&
            p.rpm >= model.rpmMin &&
            p.rpm <= model.rpmMax &&
            p.freq_hz <= model.freqMax,
        )
        .map((p, i) => (
          <Pin
            key={`${p.source_id}-${p.harmonic}`}
            at={[model.xOfFreq(p.freq_hz), model.yOfAmp(p.amplitude), model.zOfRpm(p.rpm)]}
            colour={sourceColour(p.source_id, components, theme)}
            name={`${sourceLabel(p.source_id, components, i18n)} ${t('workspace.sources.harmonic', {
              order: p.harmonic,
            })}`}
            rank={RANK.peak + i / 100}
          />
        ))}
    </group>
  );
}

/** A dot on a point of the surface, with its name above. */
function Pin({ at, colour, name, rank }: { at: Vec3; colour: string; name: string; rank: number }) {
  return (
    <group>
      <mesh position={at}>
        <sphereGeometry args={[0.014, 12, 12]} />
        <meshBasicMaterial color={colour} />
      </mesh>
      {name && <Label kind="name" text={name} at={at} colour={colour} rank={rank} />}
    </group>
  );
}

/** The user's annotations: frequency and speed lines, bands, notes (a pin on
 *  the surface with its text) and order lines. */
function UserAnnotations({ physics, annotations }: LayerProps & { annotations: AnnotationRead[] }) {
  const { t, fmt } = useI18n();
  const scene = useScene();
  const theme = useResolvedTheme();
  const show = useUIStore((s) => s.showAnnotations);
  if (!show) return null;
  return (
    <group>
      {annotations.map((a, i) => {
        const style = {
          colour: annotationColour(a.color, theme),
          rank: RANK.annotation + i / 1000,
        };
        switch (a.annotation_type) {
          case 'frequency_line':
            if (a.freq_hz == null) return null;
            return (
              <FrequencyLine
                key={a.id}
                freqHz={a.freq_hz}
                name={named(a.label, hzText(Number(a.freq_hz.toPrecision(4)), fmt), t)}
                {...style}
              />
            );
          case 'speed_line':
            if (a.rpm == null) return null;
            return (
              <SpeedLine
                key={a.id}
                rpm={a.rpm}
                name={named(a.label, fmt.rpm(a.rpm), t)}
                {...style}
              />
            );
          case 'band':
            if (a.freq_hz == null || a.freq_hz_end == null) return null;
            return (
              <Band
                key={a.id}
                loHz={a.freq_hz}
                hiHz={a.freq_hz_end}
                rpmLo={a.rpm}
                rpmHi={a.rpm_end}
                name={named(a.label, rangeText(a.freq_hz, a.freq_hz_end, fmt), t)}
                {...style}
              />
            );
          case 'note':
            return <Note key={a.id} annotation={a} {...style} />;
          case 'order_line': {
            const order = t('workspace.sources.harmonic', {
              order: fmt.number(Number(a.payload.order)),
            });
            return (
              <SurfaceLine
                key={a.id}
                segments={surfacePath(scene, (rpm) => userOrderFreq(a, physics, rpm))}
                width={2}
                name={named(a.label, order, t)}
                {...style}
              />
            );
          }
          default:
            return null;
        }
      })}
    </group>
  );
}

function named(label: string, value: string, t: ReturnType<typeof useI18n>['t']) {
  return label ? t('workspace.scene.marker', { label, value }) : value;
}

/** A note: a pin at its point of the surface. */
function Note({
  annotation: a,
  colour,
  rank,
}: {
  annotation: AnnotationRead;
  colour: string;
  rank: number;
}) {
  const { model, grid, positions } = useScene();
  if (a.freq_hz == null || a.rpm == null) return null;
  if (a.rpm < model.rpmMin || a.rpm > model.rpmMax) return null;
  if (a.freq_hz < model.freqMin || a.freq_hz > model.freqMax) return null;
  const [x, z] = [model.xOfFreq(a.freq_hz), model.zOfRpm(a.rpm)];
  const text = a.label || a.payload.text?.split('\n')[0] || '';
  return (
    <Pin
      at={[x, heightAt(grid, positions, model.halfX, x, z), z]}
      colour={colour}
      name={text.length > 48 ? `${text.slice(0, 47)}…` : text}
      rank={rank}
    />
  );
}
