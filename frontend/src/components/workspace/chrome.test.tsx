import { act, render, renderHook } from '@testing-library/react';
import { useEffect, useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useUIStore } from '../../store/uiStore';
import type { Cover } from '../waterfall/sceneLabels';
import { LEFT_CARD_REM, RIGHT_CARD_REM, insetFor, useCover, useViewInsets } from './chrome';
import { stubPhoneViewport } from './fixtures';

afterEach(() => vi.unstubAllGlobals());

describe('useViewInsets', () => {
  const insets = (state: Partial<ReturnType<typeof useUIStore.getState>> = {}) => {
    useUIStore.setState({
      analysisPanel: null,
      displayOpen: false,
      showSlice: false,
      viewMode: '3d',
      ...state,
    });
    return renderHook(useViewInsets).result.current;
  };

  it('leaves room for the cards that are open', () => {
    expect(insets()).toEqual({ left: 0, right: 0, top: 0, bottom: 0 });
    expect(insets({ analysisPanel: 'sources', displayOpen: true })).toEqual({
      left: insetFor(LEFT_CARD_REM),
      right: insetFor(RIGHT_CARD_REM),
      top: 0,
      bottom: 0,
    });
    expect(insets({ showSlice: true }).bottom).toBeGreaterThan(200);
  });

  it('keeps the names clear of the closed card in the view from above', () => {
    expect(insets({ viewMode: 'top' }).top).toBeGreaterThan(100);
    // Open, the card has its own side of the view.
    expect(insets({ viewMode: 'top', analysisPanel: 'sources' }).top).toBe(0);
  });

  it('has sheets on phones, which take no room from the view, and the card above it', () => {
    stubPhoneViewport();
    expect(insets({ analysisPanel: 'sources', displayOpen: true })).toMatchObject({
      left: 0,
      right: 0,
      top: expect.any(Number),
    });
    expect(insets().top).toBeGreaterThan(80);
  });
});

describe('useCover', () => {
  const observed: Element[] = [];
  let resized = () => {};
  beforeEach(() => {
    observed.length = 0;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(changed: () => void) {
          resized = changed;
        }
        observe(part: Element) {
          observed.push(part);
        }
        disconnect() {
          observed.length = 0;
        }
      },
    );
  });

  /** A view with a card over it; `showLegend` puts one more thing there. */
  function renderView() {
    let cover!: Cover;
    function View({ legend = false }) {
      const viewRef = useRef<HTMLDivElement>(null);
      const found = useCover(viewRef);
      useEffect(() => {
        cover = found;
      }, [found]);
      return (
        <div ref={viewRef} data-testid="view">
          <p>Not over the view</p>
          <div data-chrome="left" />
          {legend && <div data-over-view="" />}
        </div>
      );
    }
    const { rerender, container } = render(<View />);
    return { cover, container, showLegend: () => rerender(<View legend />) };
  }

  it('knows what lies over the view, and where', () => {
    const { cover, container } = renderView();
    const place = (selector: string, left: number, top: number) => {
      const box = new DOMRect(left, top, 100, 50);
      container.querySelector(selector)!.getBoundingClientRect = () => box;
    };
    place('[data-testid=view]', 200, 60);
    place('[data-chrome]', 212, 72);
    expect(cover.parts()).toEqual([{ left: 12, right: 112, top: 12, bottom: 62 }]);
  });

  it('says when that changes, until it is told to stop', async () => {
    const { cover, container, showLegend } = renderView();
    const changed = vi.fn();
    const stop = cover.watch(changed);
    const card = container.querySelector('[data-chrome]')!;
    expect(observed).toContain(card);
    act(() => resized());
    expect(changed).toHaveBeenCalledTimes(1);
    // A card slides in: its size is there from the start, its place is not.
    card.dispatchEvent(new Event('animationend', { bubbles: true }));
    expect(changed).toHaveBeenCalledTimes(2);

    showLegend();
    await vi.waitFor(() => expect(observed).toContain(container.querySelector('[data-over-view]')));

    stop();
    expect(observed).toEqual([]);
    card.dispatchEvent(new Event('animationend', { bubbles: true }));
    expect(changed).toHaveBeenCalledTimes(2);
  });
});
