import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from '../api/client';
import type { PhysicsResults } from '../api/types';
import { useSettingsStore } from '../store/settingsStore';
import ConditionPanel from './ConditionPanel';
import FormError from './FormError';
import { physics as withMode, project, rating, severity } from './workspace/fixtures';

const physics: PhysicsResults = { peaks: [], severity, structural_modes: [] };

function renderPanel(props: Partial<Parameters<typeof ConditionPanel>[0]> = {}) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ConditionPanel
          project={project}
          physics={physics}
          isAnalyzing={false}
          onEnterLimits={() => {}}
          {...props}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ConditionPanel', () => {
  beforeEach(() => {
    vi.spyOn(api, 'listProjects').mockResolvedValue([project]);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    useSettingsStore.setState({ language: 'auto' });
  });

  it('shows the rating, its zone and the limits', () => {
    renderPanel();
    expect(screen.getByText('11.5')).toBeInTheDocument();
    expect(screen.getAllByText('Usable').length).toBeGreaterThan(0);
    expect(screen.getByText('Good below')).toBeInTheDocument();
    expect(screen.getAllByRole('definition').map((el) => el.textContent)).toEqual([
      '6',
      '12',
      '20',
    ]);
    expect(screen.getByText('At operating speed,', { exact: false })).toHaveTextContent(
      'At operating speed, 3,150 rpm',
    );
  });

  it('says whose limits these are, and where to enter the machine’s own', () => {
    const onEnterLimits = vi.fn();
    renderPanel({ onEnterLimits });
    const enter = screen.getByRole('button', { name: 'Enter this machine’s own' });
    expect(enter.parentElement).toHaveTextContent(/^General limits .* ISO 20816-1\./);
    fireEvent.click(enter);
    expect(onEnterLimits).toHaveBeenCalledOnce();
  });

  it.each([
    ['machine', 'Limits of the machine profile.'],
    ['measurement', 'Limits entered for this measurement.'],
  ] as const)('asks for no limits where it has those of the %s', (limits_from, text) => {
    renderPanel({ physics: { ...physics, severity: { ...severity, limits_from } } });
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enter this machine’s own' })).toBeNull();
  });

  it('shows progress while there is no rating yet', () => {
    renderPanel({ physics: undefined, isAnalyzing: true });
    expect(screen.getByText('Analysing the measurement…')).toBeInTheDocument();
  });

  it('names the structural modes and their bowl crossing', () => {
    renderPanel({ physics: withMode });
    expect(screen.getByRole('heading', { name: 'Rigid-body mode, vertical' })).toBeInTheDocument();
    expect(screen.getByText('9.19 Hz')).toBeInTheDocument();
    expect(screen.getByText(/the Bowl 1× crosses it at/)).toHaveTextContent('551 rpm');
  });

  it('says what has changed since the machine was last measured', async () => {
    const before = {
      ...project,
      id: 2,
      measured_at: '2026-03-03T12:00:00Z',
      severity: { ...rating, zone: 'good' as const, velocity_mm_s: 5, sweep_max_mm_s: 5 },
    };
    vi.spyOn(api, 'listProjects').mockResolvedValue([project, before]);
    renderPanel();
    const heading = await screen.findByRole('heading', { name: 'Since 3 Mar 2026' });
    expect(heading.closest('section')).toHaveTextContent(
      'the vibration has risen by 130%, from 5.00 mm/s (Good) to 11.5 mm/s (Usable).',
    );
    expect(screen.getByRole('link', { name: 'Compare with other measurements' })).toHaveAttribute(
      'href',
      '/machines/7/history?after=1',
    );
  });

  it('speaks German, with the German number format', () => {
    useSettingsStore.setState({ language: 'de' });
    renderPanel({ physics: withMode });
    expect(screen.getByText('11,5')).toBeInTheDocument();
    expect(screen.getByText('mm/s Effektivwert (RMS)')).toBeInTheDocument();
    expect(screen.getAllByRole('term').map((el) => el.textContent)).toEqual([
      'Gut unter',
      'Alarm',
      'Abschaltung',
    ]);
    expect(
      screen.getByRole('button', { name: 'Grenzwerte der Maschine eingeben' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Schwingung über Drehzahl' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Starrkörpermode, vertikal' })).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Gesamtschwinggeschwindigkeit über Drehzahl; Maximum 11,5\u00a0mm/s bei etwa 3.150\u00a0U/min',
    );
  });
});

describe('FormError', () => {
  it('shows the server message without the status prefix', () => {
    render(<FormError error={new Error('401 Unauthorized: Invalid email or password')} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password');
  });
});
