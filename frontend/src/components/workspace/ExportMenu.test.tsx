import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from '../../api/client';
import { download } from '../../lib/download';
import { useSettingsStore } from '../../store/settingsStore';
import { useUIStore } from '../../store/uiStore';
import ExportMenu from './ExportMenu';
import { project } from './fixtures';

vi.mock('../../lib/download', () => ({ download: vi.fn() }));

function openMenu() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ExportMenu project={project} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Export' }));
}

const csv = () => screen.getByRole('button', { name: /^Spectra as a CSV table/ });

describe('ExportMenu', () => {
  beforeEach(() => vi.mocked(download).mockClear());
  afterEach(() => {
    vi.restoreAllMocks();
    useSettingsStore.setState({ language: 'auto' });
  });

  it('leads to the report', () => {
    openMenu();
    expect(screen.getByRole('link', { name: /^Report/ })).toHaveAttribute(
      'href',
      '/projects/1/report',
    );
  });

  it('downloads the spectra under the project’s name, then closes', async () => {
    const table = new Blob(['Hz;100']);
    vi.spyOn(api, 'getSpectraCsv').mockResolvedValue(table);
    openMenu();
    fireEvent.click(csv());
    await waitFor(() => expect(download).toHaveBeenCalledWith(table, 'Demo sweep', 'csv'));
    expect(api.getSpectraCsv).toHaveBeenCalledWith(1, 'en');
    await waitFor(() => expect(screen.queryByRole('link', { name: /^Report/ })).toBeNull());
  });

  it('stays open and says so when the download fails', async () => {
    vi.spyOn(api, 'getSpectraCsv').mockRejectedValue(new Error('no connection'));
    openMenu();
    fireEvent.click(csv());
    expect(await screen.findByRole('alert')).toHaveTextContent('no connection');
    expect(csv()).toBeEnabled();
    expect(download).not.toHaveBeenCalled();
  });

  it('has the 3D view save its image', () => {
    const before = useUIStore.getState().exportSignal;
    openMenu();
    fireEvent.click(screen.getByRole('button', { name: /^Image of the view/ }));
    expect(useUIStore.getState().exportSignal).toBe(before + 1);
    expect(screen.queryByRole('link', { name: /^Report/ })).toBeNull();
  });
});
