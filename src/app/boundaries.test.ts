import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode, createElement, isValidElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  MemoryRouter,
  Outlet,
  StaticRouterProvider,
  createStaticHandler,
  createStaticRouter,
  type RouteObject,
} from 'react-router';
import { afterAll, describe, expect, it, vi } from 'vitest';

// The legal line prints the version the build inlines.
vi.stubGlobal('__APP_VERSION__', '0.0.0');

// `auth/app.ts` reads `location.hostname` as it loads, and `SignedOutShell` reaches it through
// `Sidebar`, so every module that reaches it comes in after the stub.
vi.stubGlobal('location', new URL('http://localhost:3300/'));
afterAll(() => vi.unstubAllGlobals());

const { routes } = await import('../routes');
const { Root } = await import('./Root');
const { Layout } = await import('./Layout');
const { SessionGate } = await import('./SessionGate');
const { RoleGate } = await import('./RoleGate');
const { AppFailure, NotFound } = await import('./Boundaries');
const { uk } = await import('../i18n/messages');

// The real tree with its elements as markers, since `Root`, the session's gate and `Layout` read
// stores with no server snapshot, and the role gate a read a server render never makes; a server render runs no boundary,
// so the throw is handed to the router as its error.
function stubbed(route: RouteObject): RouteObject {
  const type = isValidElement(route.element) ? route.element.type : undefined;
  let element = route.element;
  if (type === Root) element = createElement('div', { 'data-stub': 'root' }, createElement(Outlet));
  else if (type === Layout)
    element = createElement('div', { 'data-stub': 'shell' }, createElement(Outlet));
  else if (type === RoleGate || type === SessionGate) element = createElement(Outlet);
  else if (element && type !== NotFound) element = createElement('p', { 'data-stub': 'screen' });
  return { ...route, element, children: route.children?.map(stubbed) } as RouteObject;
}

const PROBE = new Error('probe #278: the message a user must not see');
const STACK_LINE = PROBE.stack!.split('\n')[1]!.trim();

/** Renders `path`, with the probe thrown at the route `at` picks from the ones it walks. */
async function render(path: string, at?: (walked: RouteObject[]) => RouteObject) {
  const handler = createStaticHandler(routes.map(stubbed));
  const context = await handler.query(new Request(`http://localhost${path}`));
  if (context instanceof Response) throw new Error(`${path} answered a Response`);
  const errors = at ? { [at(context.matches.map((m) => m.route)).id!]: PROBE } : context.errors;
  const state = { ...context, errors };
  const router = createStaticRouter(handler.dataRoutes, state);
  // The not-found reads the role for its way out; with none read, it is a user's.
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(StaticRouterProvider, { router, context: state, hydrate: false }),
    ),
  );
}

/** What no state may show: the error, its stack, the router's own fallback, a status code. */
function expectNoDetail(html: string) {
  expect(html).not.toContain(PROBE.message);
  expect(html).not.toContain(STACK_LINE);
  expect(html).not.toMatch(/<pre\b/);
  expect(html).not.toContain('Unexpected Application Error');
  expect(html).not.toContain('Hey developer');
  expect(html.replace(/<[^>]+>/g, ' ')).not.toMatch(/\b[45]\d\d\b/);
}

/** The page has one title, the `<h1>`, so a route change has one heading to move focus to. */
const h1s = (html: string) => html.match(/<h1\b/g) ?? [];

describe('not found', () => {
  it.each(['/nope', '/sign-in/x'])(
    '%s renders inside the shell, with a way back to /',
    async (path) => {
      const html = await render(path);
      expect(html).toContain('data-stub="shell"');
      expect(html).not.toContain('data-stub="screen"');
      // Focusable, so a route change lands on it (`route-focus.ts`); unlike the failed state's, it
      // takes no focus by itself.
      expect(html).toMatch(
        new RegExp(`<h1[^>]*tabindex="-1"[^>]*>${uk.boundary.notFound.title}</h1>`),
      );
      expect(h1s(html)).toHaveLength(1);
      expect(html).toContain(uk.boundary.notFound.lead);
      expect(html).toMatch(new RegExp(`<a[^>]*href="/"[^>]*>${uk.boundary.notFound.home}</a>`));
      expectNoDetail(html);
    },
  );
});

describe('a screen that throws', () => {
  it('shows the failed-screen state inside the shell', async () => {
    // The screens' boundary, the route above the screen.
    const html = await render('/', (walked) => walked.at(-2)!);
    expect(html).toContain('data-stub="shell"');
    expect(html).not.toContain('data-stub="screen"');
    // The title takes focus, so the failure is announced.
    expect(html).toMatch(new RegExp(`<h1[^>]*tabindex="-1"[^>]*>${uk.boundary.failed.title}</h1>`));
    expect(h1s(html)).toHaveLength(1);
    expect(html).toContain(uk.boundary.failed.lead);
    expect(html).toMatch(new RegExp(`<button[^>]*>${uk.boundary.failed.reload}</button>`));
    expectNoDetail(html);
  });
});

describe('the app failing', () => {
  it('shows the app-failure state in place of Root, on a portfolio route and outside it', async () => {
    for (const path of ['/overview', '/sign-in']) {
      const html = await render(path, (walked) => walked[0]!);
      expect(html, path).not.toContain('data-stub="root"');
      expect(html, path).not.toContain('data-stub="shell"');
      expect(html, path).toMatch(
        new RegExp(`<h1[^>]*tabindex="-1"[^>]*>${uk.boundary.failed.title}</h1>`),
      );
      expect(h1s(html), path).toHaveLength(1);
      expect(html, path).toContain(uk.boundary.failed.lead);
      expectNoDetail(html);
    }
  });

  // As the root route's boundary renders it: inside the router, with no query client.
  it('renders on its own, with the signed-out bar and the privacy link', () => {
    const html = renderToStaticMarkup(
      createElement(StrictMode, null, createElement(MemoryRouter, null, createElement(AppFailure))),
    );
    expect(html).toMatch(new RegExp(`<a[^>]*href="/privacy"[^>]*>${uk.privacy.link}</a>`));
    expect(html).toMatch(new RegExp(`<h1[^>]*>${uk.boundary.failed.title}</h1>`));
    expect(h1s(html)).toHaveLength(1);
    expect(html).toContain(uk.boundary.failed.lead);
    expect(html).toMatch(new RegExp(`<button[^>]*>${uk.boundary.failed.reload}</button>`));
    expect(html).toContain(`aria-label="${uk.settings.language.ariaLabel}"`);
    expectNoDetail(html);
  });
});
