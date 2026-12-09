// @vitest-environment jsdom
// Where focus lands when the discard dialog closes: «Відхилити» takes «Скасувати» away with the
// editing header, so focus goes to «Редагувати»; «Продовжити редагування» gives it back to the
// control that opened the dialog, a button or the field Escape was pressed in.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import type { EditMode } from '../../hooks/useEditMode';
import { uk } from '../../i18n/messages';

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
vi.stubGlobal(
  'ResizeObserver',
  globalThis.ResizeObserver ??
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
);
afterAll(() => vi.unstubAllGlobals());
afterEach(cleanup);

const { EditActions } = await import('./EditActions');

// A real-shaped `EditMode`, as `useEditMode` builds it, without the router's blocker. The «ask»
// button is Escape's window listener, which asks with the focus left where it was.
function Host() {
  const [editing, setEditing] = useState(true);
  const [asking, setAsking] = useState(false);
  const mode: EditMode = {
    editing,
    asking,
    start: () => setEditing(true),
    requestExit: () => setAsking(true),
    exit: () => {
      setEditing(false);
      setAsking(false);
    },
    keepEditing: () => setAsking(false),
    discard: () => {
      setEditing(false);
      setAsking(false);
    },
  };
  return (
    <>
      <EditActions mode={mode} variant="batch" onSave={() => {}} />
      <input aria-label="target" />
      <button type="button" onClick={mode.requestExit}>
        ask
      </button>
    </>
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const gone = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

/** Presses «Скасувати» with the keyboard's focus on it, and waits for the dialog. */
async function pressCancel() {
  button(uk.edit.cancel).focus();
  fireEvent.click(button(uk.edit.cancel));
  return screen.findByRole('dialog');
}

describe('the discard dialog, closed', () => {
  it('on «Відхилити» lands focus on «Редагувати», the «Скасувати» that opened it gone', async () => {
    render(<Host />);
    const dialog = await pressCancel();
    fireEvent.click(within(dialog).getByRole('button', { name: uk.edit.discard }));
    await gone();
    await waitFor(() => expect(document.activeElement).toBe(button(uk.edit.edit)));
  });

  it('on «Продовжити редагування» gives focus back to «Скасувати»', async () => {
    render(<Host />);
    const dialog = await pressCancel();
    fireEvent.click(within(dialog).getByRole('button', { name: uk.edit.keepEditing }));
    await gone();
    await waitFor(() => expect(document.activeElement).toBe(button(uk.edit.cancel)));
  });

  it('on «Продовжити редагування» gives focus back to the field Escape was pressed in', async () => {
    render(<Host />);
    const field = screen.getByLabelText('target');
    field.focus();
    fireEvent.click(button('ask'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: uk.edit.keepEditing }));
    await gone();
    await waitFor(() => expect(document.activeElement).toBe(field));
  });
});
