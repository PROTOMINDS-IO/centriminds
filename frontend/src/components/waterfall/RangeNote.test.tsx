import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { FrequencyRange } from '../../api/types';
import { useSettingsStore } from '../../store/settingsStore';
import { useUIStore } from '../../store/uiStore';
import RangeNote from './RangeNote';

/** The note of a measurement up to 1,600 Hz with nothing to see above 250. */
function renderNote(range: FrequencyRange | null, worthShowingUpTo: number | null = 250) {
  return render(<RangeNote range={range} worthShowingUpTo={worthShowingUpTo} freqMax={1600} />);
}
const button = () => screen.getByRole('button');

describe('RangeNote', () => {
  beforeEach(() => useUIStore.setState({ freqRange: 'auto' }));
  afterEach(() => useSettingsStore.setState({ language: 'auto' }));

  it('says what is left out and why, and shows it on a click', () => {
    renderNote({ min: 0, max: 250 });
    expect(screen.getByText(/Shown up to 250 Hz/)).toHaveTextContent('3%');
    expect(button()).toHaveTextContent('1,600 Hz');
    fireEvent.click(button());
    expect(useUIStore.getState().freqRange).toBe('all');
  });

  it('goes back from all of it', () => {
    useUIStore.setState({ freqRange: 'all' });
    renderNote(null);
    expect(button()).toHaveTextContent('250 Hz');
    fireEvent.click(button());
    expect(useUIStore.getState().freqRange).toBe('auto');
  });

  it('names a range of the user’s, and leaves it for all of it', () => {
    const range = { min: 100, max: 300 };
    useUIStore.setState({ freqRange: range });
    renderNote(range);
    expect(screen.getByText(/100.*300 Hz/)).toBeInTheDocument();
    fireEvent.click(button());
    expect(useUIStore.getState().freqRange).toBe('all');
  });

  it('has nothing to say when all of it is worth showing', () => {
    const { container } = renderNote(null, null);
    expect(container).toBeEmptyDOMElement();
  });

  it('is written in German', () => {
    useSettingsStore.setState({ language: 'de' });
    renderNote({ min: 0, max: 250 });
    expect(screen.getByText(/250 Hz/)).toHaveTextContent('3 %');
    expect(button()).toHaveTextContent('1.600 Hz');
  });
});
