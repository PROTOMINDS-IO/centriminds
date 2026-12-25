import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, ApiError } from '../api/client';
import type { Project } from '../api/types';
import * as f from '../components/workspace/fixtures';
import Upload from './Upload';

function renderUpload(address = '/upload') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path="/upload" element={<Upload />} />
          <Route path="/projects/:id" element={<p>Workspace</p>} />
          <Route path="/" element={<p>Measurements</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const file = (name: string, bytes = 10) => new File([new Uint8Array(bytes)], name);
const choose = (...files: File[]) =>
  fireEvent.change(screen.getByLabelText(/^Drop/), { target: { files } });
const row = (name: string) => within(screen.getByTitle(name).closest('li')!);
const project = (id: number) => ({ id }) as Project;

beforeEach(() => {
  vi.spyOn(api, 'config').mockResolvedValue({
    version: '1.2.3',
    allow_registration: false,
    first_run: false,
    local: false,
    max_upload_mb: 1,
  });
  vi.spyOn(api, 'profiles').mockResolvedValue([]);
  vi.spyOn(api, 'listProjects').mockResolvedValue([]);
});
afterEach(() => vi.restoreAllMocks());

describe('Upload', () => {
  it('names the server’s limit and refuses a larger file before sending it', async () => {
    renderUpload();
    expect(await screen.findByText(/up to 1 MB each/)).toBeInTheDocument();
    choose(file('big.odx', 1024 * 1024 + 1));
    expect(screen.getByRole('alert')).toHaveTextContent('Larger than 1 MB: big.odx.');
    expect(screen.getByRole('button', { name: 'Upload and analyse' })).toBeDisabled();
  });

  it('refuses other file types, and takes the rest', () => {
    renderUpload();
    choose(file('report.pdf'), file('run.csv'));
    expect(screen.getByRole('alert')).toHaveTextContent('not report.pdf');
    expect(row('run.csv')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('lists a file once, however often it is chosen', () => {
    renderUpload();
    const run = file('run.csv');
    choose(run, run);
    choose(run, file('other.csv'));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('sends a single file under the name given to it and opens the new project', async () => {
    const send = vi.spyOn(api, 'createProject').mockResolvedValue(project(7));
    renderUpload();
    choose(file('Line 2 run-up.ODX'));
    const name = screen.getByLabelText('Name');
    expect(name).toHaveValue('Line 2 run-up');
    fireEvent.change(name, { target: { value: 'Line 2, after balancing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Upload and analyse' }));
    expect(await screen.findByText('Workspace')).toBeInTheDocument();
    const form = send.mock.calls[0]![0];
    expect(form.get('name')).toBe('Line 2, after balancing');
    expect(form.get('machine_profile_id')).toBeNull();
  });

  it('sends several files one after the other, named after themselves, and shows the list', async () => {
    const send = vi.spyOn(api, 'createProject').mockResolvedValue(project(7));
    renderUpload();
    choose(file('Monday.odx'));
    choose(file('Tuesday.csv'), file('Monday.odx', 12), file('Wednesday.odx'));
    fireEvent.click(row('Wednesday.odx').getByRole('button', { name: 'Remove Wednesday.odx' }));
    expect(screen.queryByLabelText('Name')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Upload and analyse 3' }));
    expect(await screen.findByText('Measurements')).toBeInTheDocument();
    expect(send.mock.calls.map(([form]) => form.get('name'))).toEqual([
      'Monday',
      'Tuesday',
      'Monday',
    ]);
  });

  it('sends the machine and the measuring point that the address or the user chooses', async () => {
    const at = (id: number, sensor_location: string, sensor_direction: string | null) => ({
      ...f.project,
      id,
      measurement_metadata: {
        sensor_location,
        sensor_direction,
        unit: 'mm/s' as const,
        operator: null,
        site: null,
      },
    });
    vi.spyOn(api, 'profiles').mockResolvedValue([f.genericProfile, f.profile]);
    vi.spyOn(api, 'listProjects').mockResolvedValue([
      at(1, 'Main bearing', 'horizontal'),
      at(2, 'Gearbox', null),
      at(3, '', null),
    ]);
    const send = vi.spyOn(api, 'createProject').mockResolvedValue(project(7));
    const sent = () => {
      const form = send.mock.lastCall![0];
      return ['machine_profile_id', 'sensor_location', 'sensor_direction'].map((k) => form.get(k));
    };

    const { unmount } = renderUpload('/upload?machine=7&point=1');
    const point = await screen.findByRole('combobox', { name: 'Measuring point' });
    expect(point).toHaveDisplayValue('Main bearing, horizontal');
    expect(within(point).getAllByRole('option')).toHaveLength(3); // with "Not given"
    choose(file('a.odx'));
    fireEvent.click(screen.getByRole('button', { name: 'Upload and analyse' }));
    await screen.findByText('Workspace');
    expect(sent()).toEqual(['7', 'Main bearing', 'horizontal']);
    unmount();

    // A deleted profile is none, and other machines have other points.
    renderUpload('/upload?machine=99&point=1');
    const machine = screen.getByRole('combobox', { name: 'Machine' });
    await within(machine).findByRole('option', { name: 'Example decanter' });
    expect(machine).toHaveDisplayValue('Recognise from the file');
    expect(screen.queryByRole('combobox', { name: 'Measuring point' })).toBeNull();
    fireEvent.change(machine, { target: { value: '7' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Measuring point' }), {
      target: { value: '2' },
    });
    choose(file('b.odx'));
    fireEvent.click(screen.getByRole('button', { name: 'Upload and analyse' }));
    await screen.findByText('Workspace');
    expect(sent()).toEqual(['7', 'Gearbox', null]);
  });

  it('says what is wrong with a file, keeps the others, and tries only that one again', async () => {
    const problem = new ApiError(400, 'Row 2, column 3 is not a number', {
      code: 'csv_not_a_number',
      params: { row: 2, column: 3, value: 'n/a' },
    });
    const send = vi
      .spyOn(api, 'createProject')
      .mockRejectedValueOnce(problem)
      .mockResolvedValue(project(8));
    renderUpload();
    choose(file('broken.csv'), file('fine.odx'));
    fireEvent.click(screen.getByRole('button', { name: 'Upload and analyse 2' }));

    const link = await screen.findByRole('link', { name: 'Open' });
    expect(link).toHaveAttribute('href', '/projects/8');
    expect(row('broken.csv').getByRole('alert')).toHaveTextContent(
      'Row 2, column 3 is not a number: “n/a”.',
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Upload and analyse' }));
    expect(await screen.findByText('Measurements')).toBeInTheDocument();
    expect(send.mock.calls.map(([form]) => (form.get('file') as File).name)).toEqual([
      'broken.csv',
      'fine.odx',
      'broken.csv',
    ]);
  });
});
