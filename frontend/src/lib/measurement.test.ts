import { afterEach, describe, expect, it } from 'vitest';

import type { MeasurementMetadata, Project } from '../api/types';
import { project as base } from '../components/workspace/fixtures';
import { getI18n } from '../i18n';
import { useSettingsStore } from '../store/settingsStore';
import {
  dayOf,
  measurementBefore,
  measurementLine,
  measuringPoints,
  pointName,
  samePoint,
  sourceFile,
  tellApart,
} from './measurement';

/** Uploaded on 1 September, unless it says when it was measured. */
const project = (id: number, over: Partial<Project> = {}): Project => ({
  ...base,
  id,
  name: `Run ${id}`,
  ...over,
});

const at = (
  sensor_location: string | null,
  sensor_direction: string | null = null,
): Pick<Project, 'measurement_metadata'> => ({
  measurement_metadata: {
    sensor_location,
    sensor_direction,
    unit: 'mm/s',
    operator: null,
    site: null,
  } satisfies MeasurementMetadata,
});

describe('sourceFile', () => {
  it('is the end of the export’s path, else the uploaded file', () => {
    expect(sourceFile(project(1, { odx_header_path: 'Plant\\Decanter 3\\Run-up 2' }))).toBe(
      'Run-up 2',
    );
    expect(sourceFile(project(1))).toBe('demo-sweep.odx');
  });
});

describe('dayOf', () => {
  it('writes a day as date fields do', () => {
    expect(dayOf(new Date(2026, 2, 3, 23, 59))).toBe('2026-03-03');
  });
});

describe('tellApart', () => {
  const names = (a: string | null, b: string | null) =>
    tellApart(project(1, { measured_at: a }), project(2, { measured_at: b }), getI18n());

  it('takes the date, with the time on the same day, and the names at the same time', () => {
    expect(names('2026-03-03T12:00:00Z', '2026-09-08T12:00:00Z')).toEqual([
      '3 Mar 2026',
      '8 Sept 2026',
    ]);
    const [morning, evening] = names('2026-03-03T09:00:00Z', '2026-03-03T14:30:00Z');
    expect(morning).toContain('3 Mar 2026');
    expect(morning).not.toBe(evening);
    expect(names(null, null)).toEqual(['Run 1', 'Run 2']);
  });
});

describe('measuring points', () => {
  afterEach(() => useSettingsStore.setState({ language: 'auto' }));

  it('are the same whatever the case and the spaces around', () => {
    const bearing = project(1, at('Main bearing', 'horizontal'));
    expect(samePoint(bearing, project(2, at(' main bearing ', 'horizontal')))).toBe(true);
    expect(samePoint(bearing, project(2, at('Main bearing', 'vertical')))).toBe(false);
    expect(samePoint(bearing, project(2, at('Main bearing')))).toBe(false);
    expect(samePoint(project(1), project(2, at(null)))).toBe(true);
  });

  it('are named by what is known of them', () => {
    const name = (...point: Parameters<typeof at>) =>
      pointName(project(1, at(...point)), getI18n());
    expect(name('Main bearing', 'horizontal')).toBe('Main bearing, horizontal');
    expect(name(null, 'horizontal')).toBe('Horizontal');
    expect(name('Main bearing')).toBe('Main bearing');
    expect(pointName(project(1), getI18n())).toBe('');
    useSettingsStore.setState({ language: 'de' });
    expect(name('Hauptlager', 'vertical')).toBe('Hauptlager, vertikal');
  });

  it('are in the line below a picture, with the machine and the day', () => {
    const line = (over: Partial<Project>) => measurementLine(project(1, over), getI18n());
    const day = { measured_at: '2026-03-03T12:00:00Z' };
    expect(line({ ...day, ...at('Main bearing', 'horizontal') })).toBe(
      'Example decanter · Main bearing, horizontal · 3 Mar 2026',
    );
    expect(line(day)).toBe('Example decanter · 3 Mar 2026');
  });

  it('are listed by their latest measurement', () => {
    const bearing = at('Main bearing', 'horizontal');
    const list = measuringPoints([
      project(1, { ...bearing, measured_at: '2026-01-01T12:00:00Z' }),
      project(2, { ...bearing, measured_at: '2026-05-01T12:00:00Z' }),
      project(3, { ...at('Gearbox'), measured_at: '2026-03-01T12:00:00Z' }),
    ]);
    expect(list.map((p) => p.id)).toEqual([2, 3]);
  });
});

describe('measurementBefore', () => {
  const january = project(4, { measured_at: '2026-01-10T12:00:00Z' });
  const march = project(3, { measured_at: '2026-03-10T12:00:00Z' });
  const may = project(5, { measured_at: '2026-05-10T12:00:00Z' });

  it('is the last one of the same machine and point, by date', () => {
    const all = [
      may,
      january,
      march,
      project(6, { measured_at: '2026-04-01T12:00:00Z', machine_profile_id: 8 }),
      project(7, { measured_at: '2026-04-02T12:00:00Z', ...at('Gearbox') }),
    ];
    expect(measurementBefore(may, all)).toBe(march);
    expect(measurementBefore(march, all)).toBe(january);
    expect(measurementBefore(january, all)).toBeUndefined();
  });

  it('goes by the upload where there is no date, one after the other', () => {
    const [first, second] = [project(1), project(2)];
    expect(measurementBefore(second, [second, first])).toBe(first);
    expect(measurementBefore(first, [second, first])).toBeUndefined();
  });

  it('is none with the generic profile, which any machine can have', () => {
    const generic = { machine_profile_id: null };
    expect(measurementBefore(project(2, generic), [project(1, generic)])).toBeUndefined();
  });
});
