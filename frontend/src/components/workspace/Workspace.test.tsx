import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { hasWebGL } from '../../lib/webgl';
import Workspace from '../../pages/Workspace';
import { DEFAULT_SETTINGS, useSettingsStore } from '../../store/settingsStore';
import { useUIStore } from '../../store/uiStore';

// Server data from fixtures; the WebGL canvas cannot run in jsdom.
vi.mock('../../hooks/queries', async () => {
  const f = await import('./fixtures');
  const mutation = { mutate: () => {}, mutateAsync: async () => {}, isPending: false, error: null };
  return {
    useProject: () => ({ data: f.project, error: null }),
    useSpectrogramPreview: () => ({ data: f.spectrogram, isLoading: false, error: null }),
    useLatestPhysics: () => ({
      data: { results: f.physics, params: { inputs_hash: f.project.analysis_inputs_hash } },
      isSuccess: true,
      isLoading: false,
    }),
    useAnalyzeProject: () => mutation,
    useUpdateProject: () => mutation,
    useProfiles: () => ({ data: [f.genericProfile, f.profile] }),
    useAnnotations: () => ({ data: [], isLoading: false, error: null }),
    useSaveAnnotation: () => mutation,
    useDeleteAnnotation: () => mutation,
    useDownloadSpectra: () => mutation,
    useProjects: () => ({ data: [f.project] }),
  };
});
vi.mock('../../hooks/useMeasurementBefore', () => ({ useMeasurementBefore: () => ({}) }));
vi.mock('../waterfall/Waterfall3D', () => ({ default: () => null }));

function renderWorkspace() {
  return render(
    <MemoryRouter initialEntries={['/projects/1']}>
      <Routes>
        <Route path="/projects/:id" element={<Workspace />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Workspace', () => {
  beforeEach(() => {
    vi.mocked(hasWebGL).mockReturnValue(true);
    useSettingsStore.setState({ language: 'de', default_view: 'top', default_scale: 'log' });
    // Left over from another project.
    useUIStore.setState({ analysisPanel: 'sources', displayOpen: true, viewMode: '3d' });
  });
  afterEach(() => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    vi.restoreAllMocks();
  });

  it('opens with the user’s view defaults, and the section they had open', () => {
    renderWorkspace();
    expect(useUIStore.getState()).toMatchObject({
      viewMode: 'top',
      ampScaleMode: 'log',
      displayOpen: false,
    });
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Quellen');
  });

  it('shows the whole chrome in German', () => {
    renderWorkspace();

    const measurement = screen.getByRole('region', { name: 'Messung' });
    expect(
      within(measurement).getByRole('link', { name: 'Zurück zu den Messungen' }),
    ).toHaveAttribute('href', '/');
    expect(within(measurement).getByRole('heading', { level: 1 })).toHaveTextContent('Demo sweep');
    expect(
      within(measurement).getByText('Example decanter · 120–3.200 U/min · 0–400 Hz'),
    ).toBeInTheDocument();
    expect(within(measurement).getByRole('button', { name: 'Export' })).toBeInTheDocument();
    expect(within(measurement).getByRole('tablist', { name: 'Analyse' })).toBeInTheDocument();
    for (const name of [/^Zustand: 11,5\s*mm\/s Zulässig$/, 'Quellen', 'Maschine']) {
      expect(within(measurement).getByRole('tab', { name })).toBeInTheDocument();
    }

    const view = screen.getByRole('region', { name: 'Ansicht' });
    expect(within(view).getByRole('button', { name: 'Draufsicht' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    for (const name of [
      'Spektrum bei einer Drehzahl',
      'Automatisch drehen, wenn unbenutzt',
      'Ansicht zurücksetzen',
      'Darstellung',
    ]) {
      expect(within(view).getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.getByText(/^Ziehen zum Verschieben · Scrollen zum Zoomen/)).toBeInTheDocument();

    fireEvent.click(within(view).getByRole('button', { name: 'Darstellung' }));
    expect(within(view).getByRole('tab', { name: 'Oberfläche' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(within(view).getByRole('button', { name: 'Log' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(within(view).getByRole('tab', { name: 'Einblendungen' }));
    expect(within(view).getByRole('switch', { name: 'Strukturmoden' })).toBeInTheDocument();
    expect(within(view).getByRole('switch', { name: /^Ordnungslinien/ })).toBeInTheDocument();

    fireEvent.click(within(measurement).getByRole('tab', { name: 'Maschine' }));
    const limits = within(measurement).getByRole('group', { name: 'Schwingungsgrenzwerte' });
    expect(within(limits).getByLabelText('Abschaltung')).toHaveAttribute('placeholder', '14,7');
    expect(within(measurement).getByLabelText('Maschinenprofil')).toHaveDisplayValue(
      'Example decanter',
    );
    // The per-run parameters, each showing the profile's value.
    expect(within(measurement).getByLabelText('Differential speed (rpm)')).toHaveAttribute(
      'placeholder',
      '8',
    );
    expect(within(measurement).getByRole('option', { name: 'Vertikal' })).toBeInTheDocument();
  });

  it('shows the spectra as a flat map where the browser cannot draw in 3D', () => {
    vi.mocked(hasWebGL).mockReturnValue(false);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    useSettingsStore.setState({ language: 'en' });
    renderWorkspace();
    expect(screen.getByText(/cannot draw the 3D view/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Spectra over speed' })).toBeInTheDocument();
    // What works on the 3D view only is left out.
    expect(screen.queryByRole('region', { name: 'View' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(screen.getByRole('button', { name: /^Spectra as a CSV table/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Image of the view/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Spectrum at one speed' }));
    expect(screen.getByText('pick a speed below')).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Speed' })).toBeInTheDocument();
  });

  it('jumps from the rating to the limits', async () => {
    renderWorkspace();
    fireEvent.click(screen.getByRole('tab', { name: /^Zustand/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Grenzwerte der Maschine eingeben' }));
    expect(screen.getByRole('tabpanel', { name: 'Maschine' })).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.getByLabelText('Gut unter')).toHaveFocus());
  });
});
