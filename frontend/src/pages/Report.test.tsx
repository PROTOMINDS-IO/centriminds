import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AnnotationRead, PhysicsResults, Project } from '../api/types';
import { ApiError } from '../api/client';
import * as f from '../components/workspace/fixtures';
import { useSettingsStore } from '../store/settingsStore';
import Report from './Report';

const server = vi.hoisted(() => ({
  project: undefined as unknown,
  projectError: null as unknown,
  results: undefined as unknown,
  inputsHash: '',
  analyzeError: null as unknown,
  analyze: vi.fn(),
  annotations: undefined as unknown,
  before: {} as { before?: unknown; isPending?: boolean },
}));
vi.mock('../hooks/useMeasurementBefore', () => ({ useMeasurementBefore: () => server.before }));
vi.mock('../hooks/queries', async () => {
  const { spectrogram } = await import('../components/workspace/fixtures');
  return {
    useProject: () => ({ data: server.project, error: server.projectError }),
    useLatestPhysics: () => ({
      data: { results: server.results, params: { inputs_hash: server.inputsHash } },
      isSuccess: true,
      isLoading: false,
    }),
    useAnalyzeProject: () => ({
      mutate: server.analyze,
      isPending: false,
      error: server.analyzeError,
    }),
    useSpectrogramPreview: () => ({ data: spectrogram, error: null }),
    useAnnotations: () => ({ data: server.annotations, error: null }),
    useAppConfig: () => ({ data: { version: '9.8.7' } }),
  };
});

const annotation = {
  id: 1,
  annotation_type: 'band',
  label: 'Frame',
  freq_hz: 36.7,
  freq_hz_end: 40.7,
  rpm: null,
  payload: { text: 'Bolts loose' },
} as AnnotationRead;

function renderReport({
  project = {},
  physics = {},
}: { project?: Partial<Project>; physics?: Partial<PhysicsResults> } = {}) {
  server.project = { ...f.project, ...project };
  server.results = { ...f.physics, ...physics };
  return render(
    <MemoryRouter initialEntries={['/projects/1/report']}>
      <Routes>
        <Route path="/projects/:id/report" element={<Report />} />
      </Routes>
    </MemoryRouter>,
  );
}

const section = (name: string) => screen.getByRole('heading', { name }).closest('section')!;

describe('Report', () => {
  beforeEach(() => {
    // jsdom has no canvas.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    Object.assign(server, {
      projectError: null,
      inputsHash: f.project.analysis_inputs_hash,
      analyzeError: null,
      annotations: [],
      before: {},
    });
    server.analyze.mockClear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    useSettingsStore.setState({ language: 'auto' });
  });

  it('holds the rating, what stands out, the charts and the strongest lines', () => {
    renderReport({ physics: { peaks: [{ ...f.physics.peaks[0], rpm: 3150 }] } });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Demo sweep');
    expect(document.title).toBe('Demo sweep – Vibration report · CentriMinds');
    expect(screen.getByText('CentriMinds 9.8.7')).toBeInTheDocument();

    expect(section('Rating')).toHaveTextContent('11.5mm/s RMS');
    expect(section('Rating')).toHaveTextContent('Usable');
    expect(section('Rating')).toHaveTextContent('Overall vibration velocity from 10–400 Hz.');
    expect(within(section('What stands out')).getByRole('listitem')).toHaveTextContent(
      /^The strongest line at operating speed is Bowl \+ Scroll 1×/,
    );

    // The spectrum shown is the closest to the rated speed, 3150 rpm.
    expect(screen.getByRole('img', { name: 'Spectrum at 3,000\u00a0rpm' })).toBeInTheDocument();
    const map = screen.getByRole('img', { name: 'Spectra over speed' });
    expect(map).toHaveTextContent('Bowl + Scroll 1×');
    expect(within(section('Strongest lines')).getByRole('table')).toHaveTextContent(
      'Bowl + Scroll 1×',
    );
  });

  it('is light in either theme', () => {
    const { container } = renderReport();
    expect(container.querySelector('article')).toHaveAttribute('data-theme', 'light');
  });

  it('adds what the user wrote down, and leaves out what nobody filled in', () => {
    server.annotations = [annotation];
    renderReport({
      project: {
        notes_markdown: 'Cleaned the bowl\nbefore this run.',
        measurement_metadata: {
          site: 'Plant 2',
          sensor_location: '',
          sensor_direction: 'horizontal',
          operator: '',
          unit: 'mm/s',
        },
      },
    });
    expect(section('Annotations')).toHaveTextContent('Frame · 36.7–40.7 Hz');
    expect(section('Annotations')).toHaveTextContent('Bolts loose');
    expect(section('Notes')).toHaveTextContent('Cleaned the bowl before this run.');
    expect(screen.getByText('Plant 2')).toBeInTheDocument();
    expect(screen.getByText('Horizontal')).toBeInTheDocument();
    expect(screen.queryByText('Operator')).toBeNull();
  });

  it('has no map of a single speed', () => {
    renderReport({ physics: { is_sweep: false } });
    expect(screen.getByRole('img', { name: /^Spectrum at/ })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Spectra over speed' })).toBeNull();
  });

  it('leaves out sections with nothing in them', () => {
    renderReport();
    for (const name of ['What stands out', /^Since/, 'Annotations', 'Notes']) {
      expect(screen.queryByRole('heading', { name })).toBeNull();
    }
    expect(screen.queryByText('Measured on')).toBeNull();
  });

  it('says what has changed since the measurement before, once that is rated', () => {
    const before = {
      ...f.project,
      id: 2,
      measured_at: '2026-03-03T12:00:00Z',
      severity: { ...f.rating, velocity_mm_s: 8.5, sweep_max_mm_s: 8.5 },
    };
    server.before = { before, isPending: true };
    const { unmount } = renderReport();
    expect(screen.getByText('Preparing the report…')).toBeInTheDocument();
    unmount();

    server.before = { before, isPending: false };
    renderReport({ project: { measured_at: '2026-09-08T12:00:00Z' } });
    expect(section('Since 3 Mar 2026')).toHaveTextContent(
      'At operating speed the vibration has risen by 35%, from 8.50 mm/s to 11.5 mm/s.',
    );
    expect(screen.getByText('Measured on').nextSibling).toHaveTextContent('8 Sept 2026');
  });

  it('opens the browser’s print dialog', () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    renderReport();
    fireEvent.click(screen.getByRole('button', { name: 'Print or save as PDF' }));
    expect(print).toHaveBeenCalledOnce();
  });

  it('waits for results that match the machine profile as it is now', () => {
    server.inputsHash = 'older';
    renderReport();
    expect(screen.getByText('Preparing the report…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print or save as PDF' })).toBeDisabled();
    expect(server.analyze).toHaveBeenCalledOnce();
  });

  it('waits for the annotations, rather than print without them', () => {
    server.annotations = undefined;
    renderReport();
    expect(screen.getByText('Preparing the report…')).toBeInTheDocument();
  });

  it('says why there is none when the analysis fails, and can try again', () => {
    server.inputsHash = 'older';
    server.analyzeError = new Error('boom');
    renderReport();
    expect(screen.getByRole('alert')).toHaveTextContent('boom');
    server.analyze.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Re-analyse' }));
    expect(server.analyze).toHaveBeenCalledOnce();
  });

  it('says so when there is no such measurement', () => {
    server.projectError = new ApiError(404, 'not found');
    renderReport();
    expect(screen.getByRole('link', { name: 'Back to the measurements' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('speaks German', () => {
    useSettingsStore.setState({ language: 'de' });
    renderReport();
    expect(document.title).toBe('Demo sweep – Schwingungsbericht · CentriMinds');
    expect(section('Bewertung')).toHaveTextContent('11,5');
    expect(screen.getByRole('img', { name: 'Spektrum bei 3.000\u00a0U/min' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zurück zur Messung' })).toHaveAttribute(
      'href',
      '/projects/1',
    );
  });
});
