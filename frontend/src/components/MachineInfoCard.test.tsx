import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Project } from '../api/types';
import { dayOf } from '../lib/measurement';
import MachineInfoCard from './MachineInfoCard';
import { project } from './workspace/fixtures';

const mutate = vi.fn();
vi.mock('../hooks/queries', async () => {
  const f = await import('./workspace/fixtures');
  const vibration_limits = { good_below: null, alarm_at: 8, shutdown_at: 13 };
  const pump = { ...f.profile, id: 8, data: { ...f.profile.data, vibration_limits } };
  return {
    useUpdateProject: () => ({ mutate, error: null }),
    useProfiles: () => ({ data: [f.genericProfile, f.profile, pump] }),
    useProjects: () => ({
      data: [
        measuredAt(f.project, 'Main bearing'),
        measuredAt({ ...f.project, id: 2 }, 'Main bearing '),
        measuredAt({ ...f.project, id: 3 }, null),
        measuredAt({ ...f.project, id: 4, machine_profile_id: pump.id }, 'Pump'),
      ],
    }),
  };
});
const measuredAt = (project: Project, sensor_location: string | null): Project => ({
  ...project,
  measurement_metadata: {
    sensor_location,
    sensor_direction: null,
    unit: 'mm/s',
    operator: null,
    site: null,
  },
});

function renderCard(over: Partial<Project> = {}) {
  render(
    <MemoryRouter>
      <MachineInfoCard project={{ ...project, ...over }} />
    </MemoryRouter>,
  );
}

describe('MachineInfoCard', () => {
  beforeEach(() => mutate.mockClear());

  it('keeps both of two parameter values saved before the project refetches', () => {
    renderCard();
    const d = screen.getByLabelText('Differential speed (rpm)');
    fireEvent.change(d, { target: { value: '9.3' } });
    fireEvent.blur(d);
    const mains = screen.getByLabelText('Mains frequency (Hz)');
    fireEvent.change(mains, { target: { value: '60' } });
    fireEvent.blur(mains);
    // The project prop still has no overrides: the second save builds on the first.
    expect(mutate).toHaveBeenLastCalledWith({
      id: 1,
      body: { machine_parameters: { d: 9.3, f_mains: 60 } },
    });
  });

  describe('limits', () => {
    const group = () => within(screen.getByRole('group', { name: 'Vibration limits' }));
    const level = (name: string) => group().getByLabelText<HTMLInputElement>(name);
    const placeholders = () =>
      group()
        .getAllByRole('spinbutton')
        .map((el) => (el as HTMLInputElement).placeholder);
    function enter(name: string, value: string) {
      fireEvent.change(level(name), { target: { value } });
      fireEvent.blur(level(name));
    }

    it('are saved together, once they make a set', () => {
      renderCard();
      enter('Alarm', '7');
      expect(screen.getByRole('status')).toHaveTextContent(/^Not saved yet/);
      enter('Shutdown', '7');
      expect(screen.getByRole('status')).toHaveTextContent(/^Not saved yet/);
      expect(mutate).not.toHaveBeenCalled();

      enter('Shutdown', '11');
      expect(mutate).toHaveBeenLastCalledWith({
        id: 1,
        body: { vibration_limits: { good_below: null, alarm_at: 7, shutdown_at: 11 } },
      });
      expect(screen.getByRole('status')).toHaveTextContent(/^From the machine’s manual/);
      // Without a word on it, "good" ends at half the alarm level.
      expect(level('Good below').placeholder).toBe('3.5');
    });

    it('give way to the usual ones when emptied', () => {
      renderCard({ vibration_limits: { good_below: 3, alarm_at: 7, shutdown_at: 11 } });
      expect(level('Alarm')).toHaveValue(7);
      enter('Good below', '');
      expect(mutate).toHaveBeenLastCalledWith({
        id: 1,
        body: { vibration_limits: { good_below: null, alarm_at: 7, shutdown_at: 11 } },
      });
      enter('Alarm', '');
      expect(mutate).toHaveBeenCalledOnce();
      enter('Shutdown', '');
      expect(mutate).toHaveBeenLastCalledWith({ id: 1, body: { vibration_limits: null } });
      expect(placeholders()).toEqual(['4.5', '9.3', '14.7']);
    });

    it('show those of the machine profile while there are none', () => {
      renderCard({ machine_profile_id: 8 });
      expect(placeholders()).toEqual(['4', '8', '13']);
    });
  });

  it('saves the day it was measured, but none to come', () => {
    renderCard({ measured_at: new Date(2026, 2, 3, 9, 30).toISOString() });
    const field = screen.getByLabelText('Measured on');
    expect(field).toHaveValue('2026-03-03');
    const enter = (value: string) => {
      act(() => field.focus());
      fireEvent.change(field, { target: { value } });
      act(() => field.blur());
    };

    const today = new Date();
    enter(dayOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)));
    expect(field).toBeInvalid();
    enter('0202-03-04');
    expect(field).toBeInvalid();
    expect(mutate).not.toHaveBeenCalled();

    enter(dayOf(today));
    expect(field).toBeValid();
    today.setHours(12, 0, 0, 0);
    expect(mutate).toHaveBeenLastCalledWith({
      id: 1,
      body: { measured_at: today.toISOString() },
    });
    enter('');
    expect(mutate).toHaveBeenLastCalledWith({ id: 1, body: { measured_at: null } });
  });

  it('offers the sensor positions this machine was measured at', () => {
    renderCard();
    const list = screen.getByLabelText<HTMLInputElement>('Sensor position').list!;
    expect([...list.options].map((o) => o.value)).toEqual(['Main bearing']);
  });
});
