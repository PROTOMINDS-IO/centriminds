import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, ApiError } from '../api/client';
import type { Project } from '../api/types';
import * as f from '../components/workspace/fixtures';
import { DEFAULT_SETTINGS, useSettingsStore } from '../store/settingsStore';
import MachineHistory from './MachineHistory';

/** Velocity at operating speed by project, all of it in the bowl's 1×. */
const velocities: Record<number, number> = { 1: 4, 2: 9, 3: 6, 4: 5 };

const project = (id: number, measured_at: string | null, over: Partial<Project> = {}): Project => ({
  ...f.project,
  id,
  name: `Run ${id}`,
  measured_at,
  severity: { ...f.rating, velocity_mm_s: velocities[id]!, sweep_max_mm_s: velocities[id]! },
  ...over,
});
const at = (sensor_location: string): Partial<Project> => ({
  measurement_metadata: {
    sensor_location,
    sensor_direction: 'horizontal',
    unit: 'mm/s',
    operator: null,
    site: null,
  },
});
const march = project(1, '2026-03-03T12:00:00Z');
const september = project(2, '2026-09-08T12:00:00Z');
const november = project(3, '2026-11-17T12:00:00Z');

function serve(...projects: Project[]) {
  vi.spyOn(api, 'listProjects').mockResolvedValue(projects);
}

function Address() {
  const { pathname, search } = useLocation();
  return <p data-testid="address">{pathname + search}</p>;
}

function renderHistory(address = '/machines/7/history') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[address]}>
        <Address />
        <Routes>
          <Route path="/machines/:id/history" element={<MachineHistory />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const select = (name: string) => screen.findByRole('combobox', { name });
const choose = async (name: string, value: number) =>
  fireEvent.change(await select(name), { target: { value: String(value) } });
const options = (box: HTMLElement) =>
  within(box)
    .getAllByRole('option')
    .map((o) => o.textContent);
/** Once it holds what it is there for. */
async function card(name: string) {
  const section = (await screen.findByRole('heading', { name })).closest('section')!;
  await waitFor(() => expect(within(section).queryByRole('status')).toBeNull());
  return section;
}

describe('MachineHistory', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private changed: (boxes: { contentRect: { width: number } }[]) => void) {}
        observe() {
          this.changed([{ contentRect: { width: 480 } }]);
        }
        disconnect() {}
      },
    );
    vi.spyOn(api, 'profiles').mockResolvedValue([f.genericProfile, f.profile]);
    vi.spyOn(api, 'getCondition').mockImplementation(async (id) => ({
      ...f.condition,
      project_id: id,
      severity: {
        ...f.severity,
        velocity_mm_s: velocities[id]!,
        sweep_max_mm_s: velocities[id]!,
        trend_mm_s: [1, 2, velocities[id]!],
      },
      operating: {
        rpm: 3150,
        lines: [{ id: 'bowl@1+scroll@1', freq_hz: 52.5, amplitude: velocities[id]! }],
        unexplained: [],
      },
    }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    useSettingsStore.setState(DEFAULT_SETTINGS);
  });

  it('compares the latest measurement with the one before', async () => {
    serve(november, march, september, project(9, null, { machine_profile_id: 8 }));
    renderHistory();
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Example decanter');
    expect(document.title).toBe('History of Example decanter · CentriMinds');
    expect(screen.getByText('3 measurements')).toBeInTheDocument();
    expect(options(await select('Measurement'))).toEqual([
      '17 Nov 2026 · Run 3',
      '8 Sept 2026 · Run 2',
    ]);
    expect(options(await select('Compared with'))).toEqual([
      '8 Sept 2026 · Run 2',
      '3 Mar 2026 · Run 1',
    ]);

    expect(await card('What has changed')).toHaveTextContent(
      'At operating speed the vibration has fallen by 33%, from 9.00 mm/s to 6.00 mm/s.',
    );
    const lines = within(await card('Lines at operating speed')).getAllByRole('row');
    expect(lines[0]).toHaveTextContent(/8 Sept 2026.*17 Nov 2026/);
    expect(lines[1]).toHaveTextContent('Bowl + Scroll 1×52.59.006.00-3.00');

    const speed = within(await card('Over speed'));
    expect(speed.getByText('17 Nov 2026')).toBeInTheDocument();
    expect(speed.getByText('8 Sept 2026')).toBeInTheDocument();

    expect(
      within(await card('Over time')).getByRole('img', {
        name: 'Vibration at operating speed: 4.00\u00a0mm/s on 3 Mar 2026, 6.00\u00a0mm/s on 17 Nov 2026',
      }),
    ).toBeInTheDocument();
    const all = within(await card('All measurements'));
    expect(all.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/projects/3',
      '/projects/2',
      '/projects/1',
    ]);
  });

  it('keeps the choice in the address', async () => {
    serve(march, september, november);
    renderHistory();
    await choose('Compared with', 1);
    expect(screen.getByTestId('address')).toHaveTextContent('/machines/7/history?after=3&before=1');
    expect(await card('What has changed')).toHaveTextContent('has risen by 50%, from 4.00 mm/s');

    // Run 1 was before Run 2 as well.
    await choose('Measurement', 2);
    expect(screen.getByTestId('address')).toHaveTextContent('/machines/7/history?after=2&before=1');
    expect(options(await select('Compared with'))).toEqual(['3 Mar 2026 · Run 1']);
    expect(await card('What has changed')).toHaveTextContent('has risen by 125%, from 4.00 mm/s');
  });

  it('compares the first measurement with the latest', async () => {
    serve(march, september, november);
    renderHistory('/machines/7/history?after=1');
    expect(await select('Measurement')).toHaveDisplayValue('17 Nov 2026 · Run 3');
    expect(await select('Compared with')).toHaveDisplayValue('3 Mar 2026 · Run 1');
  });

  it('does not mix measuring points', async () => {
    serve(
      { ...march, ...at('Main bearing') },
      { ...september, ...at('Main bearing') },
      { ...november, ...at('Gearbox') },
    );
    renderHistory();
    const point = await select('Measuring point');
    expect(options(point)).toEqual(['Gearbox, horizontal', 'Main bearing, horizontal']);
    expect(screen.getByText(/^This is the only measurement at this/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'What has changed' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Over time' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Upload measurements' })).toHaveAttribute(
      'href',
      '/upload?machine=7&point=3',
    );

    fireEvent.change(point, { target: { value: '2' } });
    expect(await select('Compared with')).toHaveDisplayValue('3 Mar 2026 · Run 1');
    expect(within(await card('All measurements')).getAllByRole('link')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Upload measurements' })).toHaveAttribute(
      'href',
      '/upload?machine=7&point=2',
    );
  });

  it('reads a measurement off the chart at the pointer', async () => {
    serve(march, september, november);
    renderHistory();
    const chart = within(await card('Over time')).getByRole('img');
    vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 480 } as DOMRect);
    fireEvent.pointerMove(chart, { clientX: 60 });
    const figure = chart.closest('figure')!;
    expect(figure).toHaveTextContent('Run 13 Mar 20264.00 mm/s4.00 mm/s');
    fireEvent.pointerLeave(chart);
    expect(figure).not.toHaveTextContent('Run 1');
  });

  it('reads both measurements at one speed', async () => {
    serve(march, september, november);
    renderHistory();
    const chart = within(await card('Over speed')).getByRole('img');
    vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 480 } as DOMRect);
    fireEvent.pointerMove(chart, { clientX: 390 });
    expect(chart.closest('figure')).toHaveTextContent('3,150 rpm6.00 mm/s9.00 mm/s');
  });

  it('says where a measurement without a date stands', async () => {
    serve(march, { ...september, measured_at: null });
    renderHistory();
    expect(await card('Over time')).toHaveTextContent(/stands at the day it was uploaded/);
  });

  it('waits for the second measurement', async () => {
    serve(march);
    renderHistory();
    expect(await screen.findByText(/^This is the only measurement so far/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(within(await card('All measurements')).getByText('4.00 mm/s')).toBeInTheDocument();
  });

  it('says which measurement cannot be compared, and why', async () => {
    serve(march, { ...september, severity: null, severity_current: false });
    vi.spyOn(api, 'getCondition').mockImplementation(async (id) => {
      if (id === 2) {
        throw new ApiError(422, 'No lines in the rated band', { code: 'boom', params: {} });
      }
      return f.condition;
    });
    renderHistory();
    const changed = await card('What has changed');
    expect(await within(changed).findByRole('alert')).toHaveTextContent(
      'No lines in the rated band',
    );
    expect(changed).toHaveTextContent('Run 2');
    expect(within(await card('All measurements')).getByText('Not analysed')).toBeInTheDocument();
  });

  it('explains itself where there is nothing to compare', async () => {
    serve();
    const { unmount } = renderHistory();
    expect(
      await screen.findByRole('heading', { name: 'No measurement of this machine yet' }),
    ).toBeInTheDocument();
    unmount();

    // The generic profile is any machine's.
    serve(project(1, null, { machine_profile_id: null }));
    const generic = renderHistory('/machines/1/history');
    expect(
      await screen.findByRole('heading', { name: 'The generic profile fits any machine' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit the profile' })).toBeNull();
    generic.unmount();

    renderHistory('/machines/99/history');
    expect(await screen.findByRole('heading', { name: 'Profile not found' })).toBeInTheDocument();
  });

  it('speaks German', async () => {
    useSettingsStore.setState({ language: 'de' });
    serve(march, september);
    renderHistory();
    expect(await card('Was sich geändert hat')).toHaveTextContent(
      'ist die Schwingung um 125 % gestiegen, von 4,00 mm/s auf 9,00 mm/s.',
    );
    expect(await select('Verglichen mit')).toHaveDisplayValue('03.03.2026 · Run 1');
  });
});
