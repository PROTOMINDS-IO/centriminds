import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, ApiError } from '../api/client';
import type { Project } from '../api/types';
import * as f from '../components/workspace/fixtures';
import { DEFAULT_SETTINGS, useSettingsStore } from '../store/settingsStore';
import Dashboard from './Dashboard';

const HOUR = 3_600_000;

const project = (over: Partial<Project>): Project => ({
  ...f.project,
  created_at: new Date(Date.now() - 3 * HOUR).toISOString(),
  ...over,
});

function renderDashboard() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const optionTexts = (select: HTMLElement) =>
  within(select)
    .getAllByRole('option')
    .map((o) => o.textContent);

beforeEach(() => {
  // Thumbnails load when scrolled into view; here they never are.
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(api, 'listProjects').mockResolvedValue([
    project({
      id: 1,
      name: 'Dekanter Nord',
      measured_at: '2026-11-17T12:00:00Z',
      severity: { ...f.rating, zone: 'alarm', velocity_mm_s: 15.24 },
    }),
    project({
      id: 2,
      name: 'Dekanter Süd',
      created_at: new Date(Date.now() - HOUR).toISOString(),
      measured_at: '2026-03-03T12:00:00Z',
      machine_profile_id: null,
      severity: null,
      severity_current: false,
    }),
  ]);
  // The second one cannot be rated.
  vi.spyOn(api, 'getCondition').mockRejectedValue(new ApiError(422, 'not ratable'));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  useSettingsStore.setState(DEFAULT_SETTINGS);
});

describe('Dashboard', () => {
  it('speaks German: header, filters, columns and rows', async () => {
    useSettingsStore.setState({ language: 'de' });
    renderDashboard();

    expect(
      await screen.findByText('2 Messungen · davon 1 mit Alarm oder schlechter'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Messungen' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Messungen hochladen' })).toHaveAttribute(
      'href',
      '/upload',
    );

    const search = screen.getByRole('textbox', { name: 'Messungen durchsuchen' });
    expect(search).toHaveAttribute('placeholder', 'Namen, Dateien oder Maschinen suchen');
    expect(optionTexts(screen.getByRole('combobox', { name: 'Nach Zustand filtern' }))).toEqual([
      'Alle Zustände',
      'Alarm oder schlechter',
      'Nicht analysiert',
    ]);
    expect(optionTexts(screen.getByRole('combobox', { name: 'Sortierung' }))).toEqual([
      'Neu hinzugefügt',
      'Zuletzt gemessen',
      'Höchste Schwingung',
      'Name (A–Z)',
    ]);
    for (const column of ['Spektrum', 'Messung', 'Maschine', 'Zustand', 'Gemessen']) {
      expect(screen.getByText(column)).toBeInTheDocument();
    }

    // Last added first: Süd (an hour ago), then Nord (three hours ago, rated).
    const rows = screen.getAllByRole('listitem');
    expect(within(rows[0]).getByText('03.03.2026')).toBeInTheDocument();
    expect(within(rows[0]).getByText('vor 1 Stunde hinzugefügt')).toBeInTheDocument();
    expect(await within(rows[0]).findByText('Nicht analysiert')).toBeInTheDocument();
    expect(within(rows[1]).getByText('17.11.2026')).toBeInTheDocument();
    expect(within(rows[1]).getByText('vor 3 Stunden hinzugefügt')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Alarm')).toBeInTheDocument();
    // (getByText folds the no-break space before the unit into a plain one.)
    expect(within(rows[1]).getByText('15,2 mm/s')).toBeInTheDocument();
    expect(within(rows[1]).getByText('120–3.200 U/min')).toBeInTheDocument();
    expect(
      within(rows[1]).getByRole('button', { name: 'Dekanter Nord löschen' }),
    ).toBeInTheDocument();
  });

  it('filters and sorts', async () => {
    renderDashboard();
    await screen.findByText('2 measurements · 1 at alarm level or above');
    const names = () =>
      screen.getAllByRole('link', { name: /^Dekanter/ }).map((l) => l.textContent);
    expect(names()).toEqual(['Dekanter Süd', 'Dekanter Nord']);

    for (const value of ['severity', 'measured']) {
      fireEvent.change(screen.getByRole('combobox', { name: 'Sort' }), { target: { value } });
      expect(names()).toEqual(['Dekanter Nord', 'Dekanter Süd']);
    }

    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by condition' }), {
      target: { value: 'unrated' },
    });
    expect(names()).toEqual(['Dekanter Süd']);

    fireEvent.change(screen.getByRole('textbox', { name: 'Search measurements' }), {
      target: { value: 'nord' },
    });
    expect(screen.getByText('No measurement matches those filters.')).toBeInTheDocument();
  });

  it('links a machine that has a profile of its own to its history', async () => {
    renderDashboard();
    expect(await screen.findByRole('link', { name: 'Example decanter' })).toHaveAttribute(
      'href',
      '/machines/7/history',
    );
    expect(screen.getByText('Generic (rotor speed only)').closest('a')).toBeNull();
  });

  it('warns of a good rating with an alarm on the way to operating speed', async () => {
    const severity = { ...f.rating, zone: 'good' as const, velocity_mm_s: 5.2 };
    vi.spyOn(api, 'listProjects').mockResolvedValue([
      project({ id: 1, severity }),
      project({
        id: 2,
        severity: {
          ...severity,
          sweep_max_zone: 'alarm',
          sweep_max_mm_s: 16.4,
          sweep_max_rpm: 2306,
        },
      }),
    ]);
    renderDashboard();
    await screen.findByText('2 measurements');
    const [first, second] = screen.getAllByRole('listitem');
    expect(within(first!).queryByTitle(/Below operating speed/)).toBeNull();
    expect(
      within(second!).getByTitle(
        /^Below operating speed the vibration reaches 16\.4\smm\/s at 2,306\srpm \(Alarm\)/,
      ),
    ).toBeInTheDocument();
  });

  it('asks before it deletes a project', async () => {
    const remove = vi.spyOn(api, 'deleteProject').mockResolvedValue({ deleted: 1 });
    renderDashboard();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Dekanter Nord' }));
    const question = screen.getByRole('alertdialog', { name: 'Delete “Dekanter Nord”?' });
    fireEvent.click(within(question).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(remove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Dekanter Nord' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith(1));
  });

  it('offers sample data to an account without measurements', async () => {
    useSettingsStore.setState({ language: 'de' });
    const list = vi.spyOn(api, 'listProjects').mockResolvedValue([]);
    const add = vi.spyOn(api, 'addSamples').mockImplementation(async () => {
      list.mockResolvedValue([project({ id: 7, name: 'Beispiel D-500 · Inbetriebnahme' })]);
      return { added: 1 };
    });
    renderDashboard();
    fireEvent.click(await screen.findByRole('button', { name: 'Beispieldaten laden' }));
    expect(
      await screen.findByRole('link', { name: 'Beispiel D-500 · Inbetriebnahme' }),
    ).toBeInTheDocument();
    expect(add).toHaveBeenCalledWith('de');
  });
});
