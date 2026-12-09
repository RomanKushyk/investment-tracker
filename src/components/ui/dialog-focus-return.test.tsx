// @vitest-environment jsdom
// A closed dialog gives focus back to the control that opened it. The hosts here have no Radix
// `Trigger`, as none of the app's do, so the wrapper has to carry the control itself.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode, useState, type ReactNode } from 'react';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

vi.stubGlobal('matchMedia', (query: string) => ({
  matches: false,
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));
afterAll(() => vi.unstubAllGlobals());
afterEach(cleanup);

const {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogTitle,
  Dialog,
  DialogTitle,
} = await import('./Dialog');

type Kind = 'dialog' | 'alert';

/** The opener, a control outside, and a dialog with a cancel and an action that leaves the opener
 *  where it is. The alert's caller takes focus on open into an input, as DangerZone's does. */
function Host({ kind }: { kind: Kind }) {
  const [open, setOpen] = useState(false);
  const [openerHere, setOpenerHere] = useState(true);
  const body: ReactNode = (
    <>
      <button type="button" onClick={() => setOpen(false)}>
        stay
      </button>
      <button type="button" onClick={() => setOpenerHere(false)}>
        drop the opener
      </button>
    </>
  );
  return (
    <>
      {openerHere && (
        <button type="button" onClick={() => setOpen(true)}>
          opener
        </button>
      )}
      <button type="button">outside</button>
      {kind === 'dialog' ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTitle>title</DialogTitle>
          <button type="button" onClick={() => setOpen(false)}>
            cancel
          </button>
          {body}
        </Dialog>
      ) : (
        <AlertDialog
          open={open}
          onOpenChange={setOpen}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            document.querySelector<HTMLInputElement>('[data-field]')?.focus();
          }}
        >
          <AlertDialogTitle>title</AlertDialogTitle>
          <AlertDialogDescription>description</AlertDialogDescription>
          <input aria-label="field" data-field="" />
          <AlertDialogCancel asChild>
            <button type="button">cancel</button>
          </AlertDialogCancel>
          {body}
        </AlertDialog>
      )}
    </>
  );
}

const opener = () => screen.getByRole('button', { name: 'opener' });

/** Focuses the opener and presses it, as a keyboard or a pointer does, then waits for the dialog. */
async function openIt(role: 'dialog' | 'alertdialog') {
  opener().focus();
  fireEvent.click(opener());
  await screen.findByRole(role);
}

const dialogs = [
  ['Dialog', 'dialog'],
  ['AlertDialog', 'alert'],
] as const;

describe.each(dialogs)('%s, closed, gives focus back to its opener', (_name, kind) => {
  const roles = kind === 'dialog' ? 'dialog' : 'alertdialog';
  const gone = () => waitFor(() => expect(screen.queryByRole(roles)).toBeNull());

  it.each([
    ['Escape', () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' })],
    ['its cancel button', () => fireEvent.click(screen.getByRole('button', { name: 'cancel' }))],
    [
      'an action that leaves the opener in place',
      () => fireEvent.click(screen.getByRole('button', { name: 'stay' })),
    ],
  ])('on %s', async (_how, close) => {
    render(<Host kind={kind} />);
    await openIt(roles);
    close();
    await gone();
    await waitFor(() => expect(document.activeElement).toBe(opener()));
  });

  it('on Escape under StrictMode', async () => {
    render(
      <StrictMode>
        <Host kind={kind} />
      </StrictMode>,
    );
    await openIt(roles);
    expect(screen.getByRole(roles)).toBeTruthy();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await gone();
    await waitFor(() => expect(document.activeElement).toBe(opener()));
  });

  it('and leaves the body focused, throwing nothing, when the opener left meanwhile', async () => {
    render(<Host kind={kind} />);
    await openIt(roles);
    fireEvent.click(screen.getByRole('button', { name: 'drop the opener' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await gone();
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(document.activeElement).toBe(document.body);
  });

  it('and leaves a focus placed after the close began where it was put', async () => {
    render(<Host kind={kind} />);
    await openIt(roles);
    fireEvent.click(screen.getByRole('button', { name: 'stay' }));
    const outside = screen.getByText('outside');
    outside.focus();
    await gone();
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(document.activeElement).toBe(outside);
  });
});
