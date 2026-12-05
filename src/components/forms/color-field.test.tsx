// @vitest-environment jsdom
// The «Колір» field (palette.md § Signed, D2): a button that opens a popover holding one radio
// group of eight swatches. The WAI-ARIA radio group pattern gives the arrows; the field adds the
// open keys, the close keys and the pick-and-close.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import type { ColorKey } from '@quirenote/core/types';
import { uk } from '../../i18n/messages';

// The language lives in a persisted store, which writes through on every change.
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
afterAll(() => vi.unstubAllGlobals());

const { ColorField } = await import('./ColorField');
const { useSettings } = await import('../../state/settings');

afterEach(() => {
  cleanup();
  useSettings.setState({ language: 'uk' });
});

const NAMES = [
  'Мідний',
  'Бронзовий',
  'Сланцевий',
  'Лавандовий',
  'Оливковий',
  'Трояндовий',
  'Патиновий',
  'Моховий',
];

function Harness({ initial = 'c2' }: { initial?: ColorKey }) {
  const [value, setValue] = useState<ColorKey>(initial);
  return (
    <>
      <ColorField value={value} onChange={setValue} label={uk.asset.field.color} />
      <output>{value}</output>
    </>
  );
}

const trigger = () => document.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!;
const radio = (name: string) => screen.getByRole('radio', { name });
const shown = () => document.querySelector('output')!.textContent;

/** An arrow pressed and released, as Radix reads it: held during the focus move it checks. */
async function arrow(from: HTMLElement, key: string) {
  fireEvent.keyDown(from, { key });
  await waitFor(() => expect(document.activeElement).not.toBe(from));
  fireEvent.keyUp(document.activeElement!, { key });
}

async function open() {
  fireEvent.click(trigger());
  await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy());
}

describe('the field is a button that names the chosen colour in words', () => {
  it('is a plain button announcing a dialog, showing the colour by name', () => {
    render(<Harness />);
    expect(trigger().getAttribute('type')).toBe('button');
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(trigger().textContent).toContain('Бронзовий');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // A label around the button would name it «Колір» and no more.
  it('is named by its field and the colour it holds', () => {
    render(<Harness />);
    expect(screen.getByRole('button', { name: 'Колір: Бронзовий' })).toBe(trigger());
  });

  it('opens one radio group named «Колір», a swatch per colour, the chosen one checked', async () => {
    render(<Harness />);
    await open();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('dialog').getAttribute('aria-labelledby')).not.toBeNull();
    expect(screen.getByRole('radiogroup', { name: 'Колір' })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(NAMES);
    expect(radio('Бронзовий').getAttribute('aria-checked')).toBe('true');
    expect(
      screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true'),
    ).toHaveLength(1);
  });

  it('names the colours in the language in use', async () => {
    useSettings.setState({ language: 'en' });
    render(<Harness />);
    expect(trigger().textContent).toContain('Bronze');
    await open();
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual([
      'Copper',
      'Bronze',
      'Slate',
      'Lavender',
      'Olive',
      'Rose',
      'Patina',
      'Moss',
    ]);
  });
});

describe('the keyboard works as the palette signs it', () => {
  it('opens on a click, which is what Enter and Space reach on a native button', async () => {
    render(<Harness />);
    await open();
    await waitFor(() => expect(document.activeElement).toBe(radio('Бронзовий')));
  });

  it('opens on ArrowDown, with focus on the chosen swatch', async () => {
    render(<Harness initial="c6" />);
    fireEvent.keyDown(trigger(), { key: 'ArrowDown' });
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy());
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(radio('Трояндовий')));
  });

  it('moves and selects with the arrows, and stays open', async () => {
    render(<Harness />);
    await open();
    await waitFor(() => expect(document.activeElement).toBe(radio('Бронзовий')));
    await arrow(radio('Бронзовий'), 'ArrowRight');
    expect(document.activeElement).toBe(radio('Сланцевий'));
    expect(radio('Сланцевий').getAttribute('aria-checked')).toBe('true');
    expect(shown()).toBe('c3');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('makes the checked swatch the one tab stop, and moves it with the arrows', async () => {
    render(<Harness />);
    await open();
    const stops = () => screen.getAllByRole('radio').filter((r) => r.tabIndex === 0);
    expect(stops()).toEqual([radio('Бронзовий')]);
    await waitFor(() => expect(document.activeElement).toBe(radio('Бронзовий')));
    await arrow(radio('Бронзовий'), 'ArrowRight');
    expect(stops()).toEqual([radio('Сланцевий')]);
  });

  // The group is focusable for Radix's hand-off to the checked radio; a press on a gap between
  // the cells would park focus there, unseen and deaf to the arrows.
  it('takes no focus from a press on the gap between the swatches', async () => {
    render(<Harness />);
    await open();
    expect(fireEvent.mouseDown(screen.getByRole('radiogroup')), 'the group took the press').toBe(
      false,
    );
    expect(fireEvent.mouseDown(radio('Моховий')), 'a swatch lost its press').toBe(true);
  });

  it('closes on Enter, with focus back on the field', async () => {
    render(<Harness />);
    await open();
    await waitFor(() => expect(document.activeElement).toBe(radio('Бронзовий')));
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(shown()).toBe('c2');
  });

  it('closes on Escape, with focus back on the field and the colour as it was', async () => {
    render(<Harness />);
    await open();
    await waitFor(() => expect(document.activeElement).toBe(radio('Бронзовий')));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
    expect(shown()).toBe('c2');
  });

  // Radix arms its outside listener in a `setTimeout(0)` and closes on the press's click, so the
  // press waits one tick and ends in a click. A press on a part that takes no focus (the body, a
  // heading) drops focus on the body; Radix's non-modal popover skips the hand-back after an
  // outside press, so the field asks for it itself.
  it('closes on a press outside, with focus back on the field', async () => {
    render(<Harness />);
    await open();
    await waitFor(() => expect(document.activeElement).toBe(radio('Бронзовий')));
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    fireEvent.pointerDown(document.body);
    act(() => (document.activeElement as HTMLElement).blur());
    fireEvent.click(document.body);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(shown()).toBe('c2');
  });
});

describe('a press on a swatch picks and closes', () => {
  it('writes the colour, closes, returns focus to the field and shows the new name', async () => {
    render(<Harness />);
    await open();
    fireEvent.click(radio('Моховий'), { detail: 1 });
    expect(shown()).toBe('c8');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
    expect(trigger().textContent).toContain('Моховий');
  });

  it('closes on the already-chosen swatch too, and changes nothing', async () => {
    render(<Harness />);
    await open();
    fireEvent.click(radio('Бронзовий'), { detail: 1 });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(shown()).toBe('c2');
  });
});
