import { afterEach, describe, expect, it } from 'vitest';

import type { AttributedPeak, OrderLine } from '../api/types';
import { getI18n } from '../i18n';
import { useSettingsStore } from '../store/settingsStore';
import { structuralModeName, usualName } from './machineName';
import { goodLimit, ZONES, ZONE_ORDER, zoneLabel } from './severity';
import {
  type Components,
  lineLabel,
  membersOf,
  sourceColour,
  sourceLabel,
  strongestLines,
} from './sources';

describe('severity presentation', () => {
  it('has a label and colour for every zone, in order', () => {
    expect(ZONE_ORDER).toEqual(['good', 'usable', 'alarm', 'shutdown']);
    for (const z of ZONE_ORDER) {
      expect(zoneLabel(z, getI18n().t)).toBeTruthy();
      expect(ZONES[z].hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('puts the end of "good" at half the alarm level where it is not said', () => {
    expect(goodLimit({ good_below: 5, alarm_at: 12, shutdown_at: 20 })).toBe(5);
    expect(goodLimit({ good_below: null, alarm_at: 12, shutdown_at: 20 })).toBe(6);
  });

  it('formats velocities with sensible precision', () => {
    const { mmS } = getI18n().fmt;
    expect(mmS(7.777)).toBe('7.78\u00a0mm/s');
    expect(mmS(11.46)).toBe('11.5\u00a0mm/s');
    expect(mmS(0.003412)).toBe('0.0034\u00a0mm/s');
    expect(mmS(0)).toBe('0.00\u00a0mm/s');
  });
});

describe('sources', () => {
  const components: Components = [
    { key: 'bowl', label: 'Bowl', kind: 'shaft', max_order: 10 },
    { key: 'mains', label: 'Mains', kind: 'electrical', max_order: 3 },
    { key: 'scroll', label: 'Scroll', kind: 'shaft', max_order: 10 },
  ];

  it('names components as their profile does and tidies unknown ids', () => {
    expect(sourceLabel('scroll', components)).toBe('Scroll');
    expect(sourceLabel('new_source_x', components)).toBe('New source x');
    expect(sourceLabel(null, components)).toBe('Unattributed');
  });

  it('colours mechanical components by their place, electrical ones neutral', () => {
    expect(sourceColour('bowl', components, 'dark')).toBe('#3987e5');
    // The mains takes no slot: the scroll gets the second.
    expect(sourceColour('scroll', components, 'dark')).toBe('#d55181');
    expect(sourceColour('mains', components, 'dark')).toBe('#94a3b8');
    expect(sourceColour('unknown', components, 'light')).toBe('#64748b');
  });

  it('names merged lines once per shared order', () => {
    const merged = { members: membersOf('bowl@1+scroll@1') };
    expect(lineLabel(merged, components)).toBe('Bowl + Scroll 1×');
    expect(lineLabel({ members: membersOf('belt@2+belt_flex@1') }, components)).toBe(
      'Belt 2× + Belt flex 1×',
    );
    const many = { members: membersOf('bowl@3+scroll@3+mains@3+gear@3') };
    expect(lineLabel(many, components)).toBe('Bowl + Scroll + Mains 3× +1');
  });

  it('lists each line once, by its highest peak', () => {
    const peak = (source_id: string | null, harmonic: number, freq_hz: number, amplitude: number) =>
      ({ source_id, harmonic, freq_hz, amplitude, confidence: 0.9 }) as AttributedPeak;
    const merged = { id: 'bowl@1+scroll@1', members: membersOf('bowl@1+scroll@1') } as OrderLine;
    const peaks = [
      peak('bowl', 1, 50, 4),
      peak('scroll', 1, 40, 5),
      peak('bowl', 2, 100, 1),
      peak(null, 0, 70, 3),
      peak(null, 0, 72, 2),
      peak(null, 0, 90, 0.5),
    ];
    expect(
      strongestLines({ peaks, order_lines: [merged] }).map((l) => [
        l.line?.id ?? null,
        l.peak.freq_hz,
      ]),
    ).toEqual([
      ['bowl@1+scroll@1', 40],
      [null, 70],
      ['bowl@2', 100],
      [null, 90],
    ]);
  });
});

describe('names from machine profiles', () => {
  afterEach(() => useSettingsStore.setState({ language: 'auto' }));

  it('gives rigid-body modes in the user’s language, others as written', () => {
    useSettingsStore.setState({ language: 'de' });
    const de = getI18n();
    expect(structuralModeName('Rigid-body mode, vertical', de)).toBe('Starrkörpermode, vertikal');
    expect(structuralModeName('Rigid-body mode', de)).toBe('Starrkörpermode');
    expect(structuralModeName('Bending mode 2', de)).toBe('Bending mode 2');

    useSettingsStore.setState({ language: 'en' });
    expect(structuralModeName('Rigid-body mode, vertical', getI18n())).toBe(
      'Rigid-body mode, vertical',
    );
  });

  it('gives the parts that the templates name in the user’s language, others as written', () => {
    const components = [
      { key: 'bowl', label: 'Bowl', kind: 'shaft' as const, max_order: 5 },
      { key: 'pump', label: 'Feed pump', kind: 'shaft' as const, max_order: 5 },
    ];
    useSettingsStore.setState({ language: 'de' });
    expect(sourceLabel('bowl', components)).toBe('Trommel');
    expect(sourceLabel('pump', components)).toBe('Feed pump');
    expect(usualName('Belt', getI18n())).toBe('Riemen');

    useSettingsStore.setState({ language: 'en' });
    expect(sourceLabel('bowl', components)).toBe('Bowl');
    expect(usualName('Riemen', getI18n())).toBe('Riemen');
  });
});
