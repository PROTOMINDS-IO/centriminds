import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Menu from './Menu';

const button = () => screen.getByRole('button', { name: 'More' });
const item = () => screen.queryByRole('button', { name: 'Item' });

describe('Menu', () => {
  beforeEach(() => {
    render(
      <>
        <Menu label="More" button="…" buttonClassName="">
          {(close) => (
            <button type="button" onClick={close}>
              Item
            </button>
          )}
        </Menu>
        <button type="button">Elsewhere</button>
      </>,
    );
    fireEvent.click(button());
  });

  it('opens and closes with its button, and an item can close it', () => {
    expect(button()).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(button());
    expect(item()).toBeNull();
    fireEvent.click(button());
    fireEvent.click(item()!);
    expect(item()).toBeNull();
    expect(button()).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps Escape to itself and hands focus back to its button', () => {
    const cardAround = vi.fn((e: KeyboardEvent) => e.defaultPrevented);
    window.addEventListener('keydown', cardAround);
    fireEvent.keyDown(item()!, { key: 'Escape' });
    window.removeEventListener('keydown', cardAround);
    expect(item()).toBeNull();
    expect(button()).toHaveFocus();
    expect(cardAround).toHaveReturnedWith(true);
  });

  it('closes on a click outside, and when focus moves on past it', () => {
    fireEvent.mouseDown(document.body);
    expect(item()).toBeNull();

    fireEvent.click(button());
    act(() => item()!.focus());
    act(() => screen.getByRole('button', { name: 'Elsewhere' }).focus());
    expect(item()).toBeNull();
  });
});
