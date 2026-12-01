// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMemoryRouter } from 'react-router';
import ts from 'typescript';
import { afterEach, describe, expect, it } from 'vitest';

import { RouterProvider } from '../__fixtures__/router';
import { InSheet } from './in-sheet';
import { PanelLink } from './panel-link';

afterEach(cleanup);

// A tap on the route on screen is a replace, which resets the scroll (WHATWG, `NavigateEvent.scroll`);
// in the «Ще» sheet it keeps the place instead, since the Back that spends the sheet's entry restores it.
function mount(sheet: boolean, at = '/a') {
  const links = (
    <InSheet value={sheet}>
      <PanelLink to="/a">a</PanelLink>
      <PanelLink to="/b">b</PanelLink>
    </InSheet>
  );
  const router = createMemoryRouter(
    [
      { path: '/a', element: links },
      { path: '/b', element: links },
    ],
    { initialEntries: [at] },
  );
  render(<RouterProvider router={router} />);
  return router;
}
const tap = (name: string) => act(() => void fireEvent.click(screen.getByText(name)));

describe("the panel's links", () => {
  it('keep the place on the route on screen in the sheet', async () => {
    const router = mount(true);
    await tap('a');
    expect(router.state.historyAction).toBe('REPLACE');
    expect(router.state.preventScrollReset).toBe(true);
  });

  it('reset the scroll for another route in the sheet', async () => {
    const router = mount(true);
    await tap('b');
    expect(router.state.location.pathname).toBe('/b');
    expect(router.state.preventScrollReset).toBe(false);
  });

  // NavLink replaces only on the whole path; with a query or a hash on screen the tap is a push.
  it('reset the scroll in the sheet when the tap pushes, the address carrying more', async () => {
    const router = mount(true, '/a?from=sign-in');
    await tap('a');
    expect(router.state.historyAction).toBe('PUSH');
    expect(router.state.preventScrollReset).toBe(false);
  });

  it('reset the scroll on the route on screen in the panel, as a re-tap goes to the top', async () => {
    const router = mount(false);
    await tap('a');
    expect(router.state.historyAction).toBe('REPLACE');
    expect(router.state.preventScrollReset).toBe(false);
  });
});

// Comments are cut, so a sentence naming a tag is no tag.
function stripTs(source: string, file: string): string {
  const sf = ts.createSourceFile(
    file,
    source,
    // Parsed JSDoc puts a comment's own tokens in the walk: a `//` inside a JSDoc type is then
    // cut on its own, and the rest of the block is left.
    { languageVersion: ts.ScriptTarget.Latest, jsDocParsingMode: ts.JSDocParsingMode.ParseNone },
    true,
  );
  // Not in the public typings; typescript-estree reads the same field and throws on it too.
  const [error] = (sf as unknown as { parseDiagnostics: ts.Diagnostic[] }).parseDiagnostics;
  if (error) {
    const why = ts.flattenDiagnosticMessageText(error.messageText, ' ');
    throw new Error(`${file} does not parse: ${why}`);
  }
  const cuts: [number, number][] = [];
  // Returns nothing: a truthy return stops TypeScript's iteration.
  const cut = (pos: number, end: number) => {
    cuts.push([pos, end]);
  };
  // Every comment is trivia before some token; JSX text is a token, never trivia.
  const visit = (node: ts.Node): void => {
    if (!ts.isTokenKind(node.kind)) return node.getChildren(sf).forEach(visit);
    if (node.kind === ts.SyntaxKind.JsxText) return;
    ts.forEachTrailingCommentRange(source, node.pos, cut);
    ts.forEachLeadingCommentRange(source, node.pos, cut);
  };
  visit(sf);
  let out = '';
  let at = 0;
  for (const [pos, end] of cuts) {
    // At position 0 the leading scan starts collecting at once and repeats the trailing scan.
    if (pos < at) continue;
    out += source.slice(at, pos) + source.slice(pos, end).replace(/[^\r\n\u2028\u2029]/g, '');
    at = end;
  }
  return out + source.slice(at);
}

const SIDEBAR = stripTs(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'Sidebar.tsx'), 'utf8'),
  'Sidebar.tsx',
);

// The keep-the-place reaches the sheet only through its wiring: the sheet provides `InSheet`, and
// the rows it draws are `PanelLink`s, where a `NavLink` would reset the scroll.
describe("the sheet's wiring", () => {
  it('wraps the sheet panel in InSheet', () => {
    const sheet = SIDEBAR.slice(SIDEBAR.indexOf('export function MoreSheet'));
    expect(sheet).toMatch(/<InSheet value>\s*<SidebarPanel variant="sheet" \/>\s*<\/InSheet>/);
  });

  it("keeps NavLink to the rows the sheet never draws: the super-admin's two and the legal links", () => {
    expect(SIDEBAR.match(/<NavLink\b/g)).toHaveLength(3);
    const admin = SIDEBAR.slice(
      SIDEBAR.indexOf('function AdminNav'),
      SIDEBAR.indexOf('function SidebarPanel'),
    );
    expect(admin.match(/<NavLink\b/g)).toHaveLength(2);
    const legal = SIDEBAR.slice(SIDEBAR.indexOf('LEGAL_LINKS.map'));
    expect(legal.match(/<NavLink\b/g)?.length).toBeGreaterThanOrEqual(1);
  });
});
