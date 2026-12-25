import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import ConfirmDialog from './ConfirmDialog';
import Dialog from './Dialog';

function Opener({ children }: { children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      {open && children(() => setOpen(false))}
    </>
  );
}

const open = () => {
  const opener = screen.getByRole('button', { name: 'Open' });
  opener.focus();
  fireEvent.click(opener);
  return opener;
};

describe('Dialog', () => {
  it('keeps Tab inside, and hands focus back when it closes', () => {
    render(
      <Opener>
        {(close) => (
          <Dialog title="About" onClose={close}>
            <a href="/one">One</a>
            <a href="/two">Two</a>
          </Dialog>
        )}
      </Opener>,
    );
    const opener = open();
    const close = screen.getByRole('button', { name: 'Close' });
    const last = screen.getByRole('link', { name: 'Two' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(close).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
  });

  it('closes on a click outside, not inside', () => {
    const onClose = vi.fn();
    render(
      <Dialog title="About" onClose={onClose}>
        Text
      </Dialog>,
    );
    fireEvent.click(screen.getByText('Text'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('ConfirmDialog', () => {
  it('starts on Cancel and goes ahead only with the named action', () => {
    const onConfirm = vi.fn();
    render(
      <Opener>
        {(close) => (
          <ConfirmDialog title="Delete it?" action="Delete" onConfirm={onConfirm} onClose={close}>
            It is gone for good.
          </ConfirmDialog>
        )}
      </Opener>,
    );
    open();
    const question = screen.getByRole('alertdialog', { name: 'Delete it?' });
    expect(question).toHaveAccessibleDescription('It is gone for good.');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onConfirm).not.toHaveBeenCalled();

    open();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
