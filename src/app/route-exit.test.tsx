// @vitest-environment jsdom
// The route change's exit (`motion.md` § Signed, E2; *Interaction rules*): the leaving screen, or a
// leaving step, stays where it stood as an inert copy and fades out over 90 ms on the signed easing,
// played from script, while the new one enters under it. Nothing freezes, so a press goes through,
// and the shell is never part of it. A history move that changes no route, a held navigation, a
// Back the browser animated itself, StrictMode's rehearsal and reduced motion play none.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { act, cleanup, render, screen } from '@testing-library/react';
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createMemoryRouter, Outlet, useBlocker, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { stripCss } from '../__fixtures__/palette';
import { RouterProvider } from '../__fixtures__/router';
import { PlaceholderScreen } from '../components/loading/Placeholder';
import { listenForSwipes } from './route-exit';
import { LoadOver, useRouteFocus } from './route-focus';
import { HeldBox, ScreenEntry, StepBox, StepEntry } from './ScreenEntry';

const media = { reduced: false };
let visibility: DocumentVisibilityState = 'visible';
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
vi.stubGlobal('matchMedia', (query: string) => ({
  get matches() {
    if (query.includes('prefers-reduced-motion')) return media.reduced;
    throw new Error(`matchMedia('${query}') has no stub in this test`);
  },
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));

interface Played {
  copy: HTMLElement;
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  /** Lets the fade end, as the browser would after 90 ms. */
  end: () => void;
}
let played: Played[] = [];
/** The blocks the entry raised (`screen-entry.ts`), in order. */
let rose: Element[] = [];
const exitFade = (keyframes: Keyframe[]) => keyframes.at(-1)?.opacity === 0;

beforeEach(() => {
  played = [];
  rose = [];
  media.reduced = false;
  visibility = 'visible';
  const animate = Element.prototype.animate;
  vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
    this: Element,
    keyframes,
    options,
  ) {
    if (!Array.isArray(keyframes) || !exitFade(keyframes)) {
      rose.push(this);
      return animate.call(this, keyframes);
    }
    let end = () => {};
    const finished = new Promise<void>((resolve) => (end = resolve));
    played.push({
      copy: this as HTMLElement,
      keyframes,
      options: options as KeyframeAnimationOptions,
      end,
    });
    return { finished, cancel() {} } as unknown as Animation;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const copies = () => [...document.querySelectorAll<HTMLElement>('[data-exit-copy]')];

function Screen({ name }: { name: string }) {
  return (
    <div>
      <h1 id={`${name}-title`} {...{ elementtiming: 'figures' }}>
        {name}
      </h1>
      <button type="button">{`press ${name}`}</button>
    </div>
  );
}

function Held() {
  const blocker = useBlocker(true);
  return <p>{blocker.state}</p>;
}

/** The shells' own box, keyed by route as theirs is. */
function Shell() {
  const { pathname } = useLocation();
  return (
    <main>
      <ScreenEntry key={pathname}>
        <Outlet />
      </ScreenEntry>
    </main>
  );
}

function mount(initial = '/a', strict = false) {
  const router = createMemoryRouter(
    [
      {
        element: <Shell />,
        children: [
          { path: '/a', element: <Screen name="a" /> },
          { path: '/b', element: <Screen name="b" /> },
          { path: '/c', element: <Screen name="c" /> },
          {
            path: '/loading',
            element: (
              <PlaceholderScreen>
                <h1>loading</h1>
                <HeldBox>
                  <p>rows</p>
                </HeldBox>
              </PlaceholderScreen>
            ),
          },
          {
            path: '/held',
            element: (
              <>
                <Screen name="held" />
                <Held />
              </>
            ),
          },
        ],
      },
    ],
    { initialEntries: [initial] },
  );
  const app = <RouterProvider router={router} />;
  render(strict ? <StrictMode>{app}</StrictMode> : app);
  return router;
}

describe('a route change', () => {
  it('leaves the old screen in place as an inert copy that fades out over 90 ms', async () => {
    const router = mount();
    await act(() => router.navigate('/b'));
    expect(played).toHaveLength(1);
    const [{ copy, keyframes, options }] = played;
    expect(copy.textContent).toBe('apress a');
    expect(keyframes).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    expect(options).toMatchObject({ duration: 90, easing: 'cubic-bezier(0.4, 0, 1, 1)' });
    expect(options.delay ?? 0).toBe(0);
    expect(copy.inert).toBe(true);
    expect(copy.getAttribute('aria-hidden')).toBe('true');
    expect(copy.style.pointerEvents).toBe('none');
    expect(copy.style.position).toBe('fixed');
    // Its paint is no figure's (*Measurement*).
    expect(copy.querySelector('[elementtiming]')).toBeNull();
    // Beside the new screen and after it, so a lookup lands on the live one first.
    expect(screen.getByRole('heading', { name: 'b' })).toBeTruthy();
    expect(copy.previousElementSibling?.textContent).toBe('bpress b');
  });

  // At 360 the header scrolls with the page, and a push returns it to the top: the copy of a screen
  // read further down is cut at the top of the box it stood in, so it never paints on the header.
  it('never paints above the box it stood in', async () => {
    const router = mount();
    const rect = (top: number) => ({ top, left: 0, width: 360, height: 900, bottom: top + 900 });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.tagName === 'MAIN') return rect(56) as DOMRect;
      // The leaving box, read 380 px down the page; the copy, as placed before it is moved there.
      return rect(this.hasAttribute('data-exit-copy') ? 0 : -324) as DOMRect;
    });
    await act(() => router.navigate('/b'));
    expect(played[0].copy.style.top).toBe('-324px');
    expect(played[0].copy.style.clipPath).toBe('inset(380px 0px 0px 0px)');
  });

  // A shorter next step shrinks the card at once: the copy of the taller one is cut at its edge.
  it('never paints below the box it stood in either', async () => {
    const router = mount();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const rect = (top: number, height: number) => ({
        top,
        left: 0,
        width: 360,
        height,
        bottom: top + height,
      });
      return (this.tagName === 'MAIN' ? rect(0, 300) : rect(0, 500)) as DOMRect;
    });
    await act(() => router.navigate('/b'));
    expect(played[0].copy.style.clipPath).toBe('inset(0px 0px 200px 0px)');
  });

  it('is gone once the fade ends', async () => {
    const router = mount();
    await act(() => router.navigate('/b'));
    expect(copies()).toHaveLength(1);
    await act(async () => played[0].end());
    expect(copies()).toEqual([]);
  });

  it('runs the same exit on a replace, on Back and on Forward', async () => {
    const router = mount();
    await act(() => router.navigate('/b', { replace: true }));
    await act(() => router.navigate('/c'));
    await act(() => router.navigate(-1));
    await act(() => router.navigate(1));
    expect(played.map((p) => p.copy.textContent)).toEqual([
      'apress a',
      'bpress b',
      'cpress c',
      'bpress b',
    ]);
  });

  it('lets a press go through at once, the next route starting its own exit', async () => {
    const router = mount();
    await act(() => router.navigate('/b'));
    await act(() => router.navigate('/c'));
    expect(screen.getByRole('heading', { name: 'c' })).toBeTruthy();
    expect(played.map((p) => p.copy.textContent)).toEqual(['apress a', 'bpress b']);
  });

  // A placeholder's box is a step, which plays none when its screen leaves with it.
  it('plays one exit, the route’s, over placeholders still showing', async () => {
    const router = mount('/loading');
    await act(() => router.navigate('/b'));
    expect(played.map((p) => p.copy.textContent)).toEqual(['loadingrows']);
  });

  it('plays none on a history move that changes no route', async () => {
    const router = mount();
    await act(() => router.navigate('/a?tab=2'));
    await act(() => router.navigate(-1));
    expect(played).toEqual([]);
  });

  it('plays none for a navigation the screen holds', async () => {
    const router = mount('/held');
    await act(() => router.navigate('/a'));
    expect(screen.getByText('blocked')).toBeTruthy();
    expect(played).toEqual([]);
  });

  it('plays none on a Back the browser animated itself, a swipe, and plays again after', async () => {
    listenForSwipes();
    const router = mount();
    await act(() => router.navigate('/b'));
    window.dispatchEvent(
      Object.assign(new PopStateEvent('popstate'), { hasUAVisualTransition: true }),
    );
    await act(() => router.navigate(-1));
    expect(played).toHaveLength(1);
    window.dispatchEvent(new MouseEvent('click'));
    await act(() => router.navigate('/c'));
    expect(played).toHaveLength(2);
  });

  it('is an instant swap under reduced motion', async () => {
    media.reduced = true;
    const router = mount();
    await act(() => router.navigate('/b'));
    expect(played).toEqual([]);
    expect(copies()).toEqual([]);
  });

  it('plays nothing for StrictMode’s rehearsal of a mount', async () => {
    mount('/a', true);
    await act(async () => {});
    expect(played).toEqual([]);
    expect(copies()).toEqual([]);
  });
});

describe('a change of shell', () => {
  /** Two screens that each draw their own card, as the signed-out pages do. */
  function Card({ name }: { name: string }) {
    return (
      <section className={`card-${name}`}>
        <ScreenEntry>
          <StepBox key={name}>
            <h1>{name}</h1>
          </StepBox>
        </ScreenEntry>
      </section>
    );
  }

  it('puts the leaving screen in the new screen’s card, and plays one exit, not one per step', async () => {
    const router = createMemoryRouter(
      [
        { path: '/a', element: <Card key="a" name="a" /> },
        { path: '/b', element: <Card key="b" name="b" /> },
      ],
      { initialEntries: ['/a'] },
    );
    render(<RouterProvider router={router} />);
    await act(() => router.navigate('/b'));
    expect(played.map((p) => p.copy.textContent)).toEqual(['a']);
    expect(played[0].copy.parentElement?.className).toBe('card-b');
  });
});

describe('a step swap', () => {
  function Steps() {
    const [step, setStep] = useState('one');
    return (
      <div>
        <StepBox key={step} className="flex flex-col">
          <h1>{step}</h1>
        </StepBox>
        <button onClick={() => setStep('two')} type="button">
          next
        </button>
      </div>
    );
  }

  it('leaves the old step in place as an inert copy that fades out', async () => {
    render(<Steps />);
    await act(async () => screen.getByRole('button', { name: 'next' }).click());
    expect(played.map((p) => p.copy.textContent)).toEqual(['one']);
    expect(played[0].copy.className).toBe('flex flex-col');
    expect(screen.getByRole('heading', { name: 'two' })).toBeTruthy();
  });

  it('loads no frame in the copy', async () => {
    function WithFrame() {
      const [on, setOn] = useState(true);
      return (
        <>
          {on && (
            <StepBox>
              <iframe title="check" src="https://example.test/widget" />
            </StepBox>
          )}
          <button onClick={() => setOn(false)} type="button">
            leave
          </button>
        </>
      );
    }
    render(<WithFrame />);
    await act(async () => screen.getByRole('button', { name: 'leave' }).click());
    expect(played[0].copy.querySelector('iframe')?.hasAttribute('src')).toBe(false);
  });
});

describe('the stylesheet', () => {
  it('replays no animation or transition inside the copy, which carries the classes that run them', () => {
    const css = stripCss(
      readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../index.css'), 'utf8'),
      'index.css',
    );
    const at = css.indexOf('[data-exit-copy] *');
    expect(at, 'a rule for the copy’s contents').toBeGreaterThan(-1);
    const body = css.slice(css.indexOf('{', at), css.indexOf('}', at));
    expect(body).toMatch(/animation:\s*none\s*!important/);
    expect(body).toMatch(/transition:\s*none\s*!important/);
  });
});

describe('a press inside the fade', () => {
  function Steps() {
    const [step, setStep] = useState(1);
    return (
      <>
        <StepEntry>
          <StepBox key={step}>
            <h1>{`step ${step}`}</h1>
            <p>{`line ${step}`}</p>
          </StepBox>
        </StepEntry>
        <button onClick={() => setStep((n) => n + 1)} type="button">
          next
        </button>
      </>
    );
  }

  it('raises the live step, never a copy still fading', async () => {
    render(<Steps />);
    const next = screen.getByRole('button', { name: 'next' });
    await act(async () => next.click());
    await act(async () => next.click());
    expect(played.map((p) => p.copy.textContent)).toEqual(['step 1line 1', 'step 2line 2']);
    expect(rose.at(-1)?.textContent).toBe('line 3');
    expect(rose.some((block) => block.closest('[data-exit-copy]'))).toBe(false);
  });

  /** The shell's box with the title focus of `Layout`. */
  function FocusShell() {
    const { pathname } = useLocation();
    const main = useRef<HTMLElement>(null);
    useRouteFocus(main, pathname, false);
    return (
      <main ref={main}>
        <ScreenEntry key={pathname}>
          <Outlet />
        </ScreenEntry>
      </main>
    );
  }

  it('moves focus to the live title, never a fading copy’s', async () => {
    const router = createMemoryRouter(
      [
        {
          element: (
            <LoadOver value={{ current: true }}>
              <FocusShell />
            </LoadOver>
          ),
          children: ['a', 'b', 'c'].map((name) => ({
            path: `/${name}`,
            element: <h1 tabIndex={-1}>{name}</h1>,
          })),
        },
      ],
      { initialEntries: ['/a'] },
    );
    render(<RouterProvider router={router} />);
    await act(() => router.navigate('/b'));
    await act(() => router.navigate('/c'));
    expect(document.activeElement?.textContent).toBe('c');
    expect(document.activeElement?.closest('[data-exit-copy]')).toBeNull();
  });
});

describe('the copy, further', () => {
  it('keeps a block that was still entering where its entry stood', async () => {
    const router = mount();
    const title = screen.getByRole('heading', { name: 'a' });
    vi.spyOn(Element.prototype, 'getAnimations').mockImplementation(
      () => [{ effect: { target: title } }] as unknown as Animation[],
    );
    const computed = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) =>
      el === title
        ? ({ opacity: '0.25', transform: 'matrix(1, 0, 0, 1, 0, 6)' } as CSSStyleDeclaration)
        : computed(el, pseudo),
    );
    await act(() => router.navigate('/b'));
    const block = played[0].copy.querySelector<HTMLElement>('h1')!;
    expect(block.style.opacity).toBe('0.25');
    expect(block.style.transform).toBe('matrix(1, 0, 0, 1, 0, 6)');
  });

  it('carries what the page reads off a live screen no further: its marks go', async () => {
    const router = mount();
    document.querySelector('[data-screen] h1')!.setAttribute('data-document', '');
    await act(() => router.navigate('/b'));
    const copy = played[0].copy;
    expect(copy.hasAttribute('data-screen')).toBe(false);
    expect(copy.querySelector('[data-screen], [data-document], [elementtiming]')).toBeNull();
  });

  it('is placed against what holds it, a glass or transformed card included', async () => {
    const router = mount();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const rect = (top: number, left: number) =>
        ({ top, left, width: 300, height: 200, bottom: top + 200, right: left + 300 }) as DOMRect;
      if (this.tagName === 'MAIN') return rect(0, 0);
      // Before it is moved, the copy sits at the card's own corner, 40 down and 20 across.
      return this.hasAttribute('data-exit-copy') ? rect(40, 20) : rect(100, 60);
    });
    await act(() => router.navigate('/b'));
    expect(played[0].copy.style.top).toBe('60px');
    expect(played[0].copy.style.left).toBe('40px');
  });

  it('keeps an inner scroll where it stood', async () => {
    const scrolled = new WeakMap<Element, number>();
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')!;
    Object.defineProperty(Element.prototype, 'scrollTop', {
      configurable: true,
      get(this: Element) {
        return scrolled.get(this) ?? 0;
      },
      set(this: Element, value: number) {
        scrolled.set(this, value);
      },
    });
    try {
      const router = mount();
      scrolled.set(screen.getByRole('button', { name: 'press a' }), 40);
      await act(() => router.navigate('/b'));
      expect(played[0].copy.querySelector('button')!.scrollTop).toBe(40);
    } finally {
      Object.defineProperty(Element.prototype, 'scrollTop', descriptor);
    }
  });

  it('hides a frame it holds, which would paint blank', async () => {
    function Frame() {
      const [on, setOn] = useState(true);
      return (
        <>
          {on && (
            <StepBox>
              <iframe title="check" src="https://example.test/widget" />
            </StepBox>
          )}
          <button onClick={() => setOn(false)} type="button">
            leave
          </button>
        </>
      );
    }
    render(<Frame />);
    await act(async () => screen.getByRole('button', { name: 'leave' }).click());
    expect(played[0].copy.querySelector('iframe')!.style.visibility).toBe('hidden');
  });

  it('is not made while the page is hidden, where its fade would never run', async () => {
    const router = mount();
    visibility = 'hidden';
    await act(() => router.navigate('/b'));
    expect(played).toEqual([]);
    expect(copies()).toEqual([]);
  });

  it('plays again on a scripted change after a swipe, the swipe spent', async () => {
    listenForSwipes();
    const router = mount();
    await act(() => router.navigate('/b'));
    window.dispatchEvent(
      Object.assign(new PopStateEvent('popstate'), { hasUAVisualTransition: true }),
    );
    await act(() => router.navigate(-1));
    await act(() => router.navigate('/c'));
    expect(played.map((p) => p.copy.textContent)).toEqual(['apress a', 'apress a']);
  });
});

describe('a route change inside a step’s fade', () => {
  function Stepped({ name }: { name: string }) {
    const [step, setStep] = useState(1);
    return (
      <>
        <StepBox key={step}>{`${name} ${step}`}</StepBox>
        <button onClick={() => setStep(2)} type="button">{`next ${name}`}</button>
      </>
    );
  }

  it('copies the screen without the step’s copy still fading in it', async () => {
    const router = createMemoryRouter(
      [
        {
          element: <Shell />,
          children: [
            { path: '/a', element: <Stepped name="a" /> },
            { path: '/b', element: <Stepped name="b" /> },
          ],
        },
      ],
      { initialEntries: ['/a'] },
    );
    render(<RouterProvider router={router} />);
    await act(async () => screen.getByRole('button', { name: 'next a' }).click());
    await act(() => router.navigate('/b'));
    expect(played.map((p) => p.copy.textContent)).toEqual(['a 1', 'a 2next a']);
  });
});

describe('review round 2', () => {
  /** A widget whose effect cleanup prunes its own DOM, as Turnstile's `remove` does. */
  function Widget() {
    const holder = useRef<HTMLDivElement>(null);
    useEffect(() => {
      const el = holder.current!;
      el.append(document.createElement('span'));
      return () => el.replaceChildren();
    }, []);
    return <div ref={holder} />;
  }

  it('copies the step as it stood at its unmount, whatever its effects prune after', async () => {
    const scrolled = new WeakMap<Element, number>();
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')!;
    Object.defineProperty(Element.prototype, 'scrollTop', {
      configurable: true,
      get(this: Element) {
        return scrolled.get(this) ?? 0;
      },
      set(this: Element, value: number) {
        scrolled.set(this, value);
      },
    });
    function Steps() {
      const [step, setStep] = useState(1);
      return (
        <>
          <StepBox key={step}>
            <Widget />
            <p data-testid={`list ${step}`}>{`step ${step}`}</p>
          </StepBox>
          <button onClick={() => setStep(2)} type="button">
            next
          </button>
        </>
      );
    }
    try {
      render(<Steps />);
      scrolled.set(screen.getByTestId('list 1'), 40);
      await act(async () => screen.getByRole('button', { name: 'next' }).click());
      expect(played).toHaveLength(1);
      expect(played[0].copy.querySelector('span')).not.toBeNull();
      expect(played[0].copy.querySelector('p')!.scrollTop).toBe(40);
    } finally {
      Object.defineProperty(Element.prototype, 'scrollTop', descriptor);
    }
  });

  it('lets a swipe that changed no screen lapse, so a later scripted change plays its exit', async () => {
    listenForSwipes();
    const now = vi.spyOn(performance, 'now').mockReturnValue(1_000);
    const router = mount();
    window.dispatchEvent(
      Object.assign(new PopStateEvent('popstate'), { hasUAVisualTransition: true }),
    );
    now.mockReturnValue(3_000);
    await act(() => router.navigate('/b'));
    expect(played).toHaveLength(1);
  });
});
