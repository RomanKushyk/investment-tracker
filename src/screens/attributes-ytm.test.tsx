// @vitest-environment jsdom
// A bond's YTM at purchase is the view's: `/view` solves it on the server against the archive's
// latest schedule for the linked bond (*External sources*), and the screen shows the served card.
// It holds no feed, so a profile that never opened the asset form's picker still sees it.
import { readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import ts from 'typescript';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import fixture from '@quirenote/core/inzhur/__fixtures__/assets-sample.json';
import { parseAssetsFeed } from '@quirenote/core/inzhur/parse';
import { makeFormat } from '@quirenote/core/money';
import { derivedYtmPct } from '@quirenote/core/view/attributes';
import { TEST_LEDGERS } from '@quirenote/core/view/test-ledgers';
import { fakeApi } from '../__fixtures__/fake-api';
import { seriesOf } from '../__fixtures__/stored-view';
import { seriesQuery, viewKey } from '../hooks/queries';
import { uk } from '../i18n/messages';
import { REPO } from '../repo-root';

// The screens end on the legal line, which reads the breakpoint: the desktop shell, panel open.
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: query.includes('min-width'),
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
  onchange: null,
}));

// The view is held in the cache the test fills, so nothing reads the API.
vi.mock('../lib/api', () => ({ repo: {} }));

const linked = TEST_LEDGERS.find((l) => l.name === 'linked')!.input;
const bond = linked.assets[0];
const f = makeFormat('uk');
const schedule = parseAssetsFeed(fixture).entries.find(
  (e) => e.ref === 'UA4000238976',
)!.paymentSchedule;
const datesOf = (payments: typeof schedule) => [...new Set(payments.map((p) => p.date))];

beforeAll(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  });
});
afterEach(cleanup);

/** The screen over the body the fake API serves, `paymentDates` being the archive's terms. */
async function screenOn(today: string, paymentDates: ReturnType<typeof served>) {
  const { Attributes } = await import('./Attributes');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tables = {
    assets: linked.assets,
    snapshots: linked.snapshots,
    transactions: linked.transactions,
  };
  const api = fakeApi({ assets: linked.assets, transactions: linked.transactions }, { today });
  api.paymentDates = paymentDates;
  const { etag, ...body } = (await (await api.fetch('http://localhost/relay/view')).json()) as {
    etag: string;
  };
  client.setQueryData(viewKey, { ...body, tag: etag });
  // The curve the item's chart reads, as /yield's cache holds it.
  client.setQueryData(seriesQuery('all').queryKey, seriesOf(tables, 'all', today));
  const { container } = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Attributes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return container;
}

/** The archive's terms for the bond's ref: its schedule and each of its dates once. */
const served = () => [{ ref: 'UA4000238976', dates: datesOf(schedule), schedule }];

/** The bond's hero row: the figure the item leads with and its «/ рік». */
const heroOf = (root: HTMLElement) =>
  root.querySelector(`[data-asset="${bond.id}"] [data-hero]`)?.textContent;

// The buy is dated 12.08.2026; on the 20th it is held, on the 1st it is yet to come.
const HELD_ON = '2026-08-20';
const AHEAD_OF = '2026-08-01';

describe('the YTM at purchase', () => {
  const solved = () => derivedYtmPct(bond, linked.transactions, schedule);

  it('is a fixture whose solved rate differs from the stored one at the precision shown', () => {
    expect(solved()).toBeDefined();
    expect(f.pctPlain(solved()!)).not.toBe(f.pctPlain(bond.expectedPct));
  });

  it('shows the rate solved against the archive’s schedule, beside the stored one', async () => {
    const root = await screenOn(HELD_ON, served());
    const text = root.textContent;
    expect(heroOf(root)).toBe(`${f.pctPlain(solved()!)}${uk.analytics.perYear}`);
    expect(text).toContain(uk.analytics.prose.ytmDerived(f.pctPlain(bond.expectedPct)));
  });

  it('shows the stored rate for a bond the archive holds no terms of', async () => {
    const root = await screenOn(HELD_ON, []);
    const text = root.textContent;
    expect(heroOf(root)).toBe(`${f.pctPlain(bond.expectedPct)}${uk.analytics.perYear}`);
    expect(text).not.toContain(uk.analytics.prose.ytmDerived(f.pctPlain(bond.expectedPct)));
  });

  // A purchase dated ahead counts in no figure until its day (*Metric families and windows*), the
  // price solved against it included.
  it('solves nothing for a purchase that is dated ahead', async () => {
    const root = await screenOn(AHEAD_OF, served());
    const text = root.textContent;
    expect(heroOf(root)).toBe(`${f.pctPlain(bond.expectedPct)}${uk.analytics.perYear}`);
    expect(text).not.toContain(uk.analytics.prose.ytmDerived(f.pctPlain(bond.expectedPct)));
  });
});

describe('the screen’s source', () => {
  const REL = 'src/screens/Attributes.tsx';
  const { options } = ts.convertCompilerOptionsFromJson(
    ts.readConfigFile(join(REPO, 'tsconfig.json'), ts.sys.readFile).config.compilerOptions,
    REPO,
  );
  // Paths compare in one case where the file system ignores it.
  const canon = (path: string) => (ts.sys.useCaseSensitiveFileNames ? path : path.toLowerCase());

  /** Every module the file names, by where TypeScript resolves it: an import, a re-export, an
   *  `import x = require()` and a dynamic `import()` of a literal. */
  function reached(): string[] {
    const sf = ts.createSourceFile(
      REL,
      readFileSync(join(REPO, REL), 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const specs: string[] = [];
    const visit = (n: ts.Node) => {
      if (
        (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) &&
        n.moduleSpecifier &&
        ts.isStringLiteralLike(n.moduleSpecifier)
      ) {
        specs.push(n.moduleSpecifier.text);
      }
      if (
        ts.isImportEqualsDeclaration(n) &&
        ts.isExternalModuleReference(n.moduleReference) &&
        ts.isStringLiteralLike(n.moduleReference.expression)
      ) {
        specs.push(n.moduleReference.expression.text);
      }
      if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) {
        const [arg] = n.arguments;
        if (arg && ts.isStringLiteralLike(arg)) specs.push(arg.text);
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
    return specs.flatMap((spec) => {
      const r = ts.resolveModuleName(spec, join(REPO, REL), options, ts.sys).resolvedModule;
      return r === undefined || r.isExternalLibraryImport
        ? []
        : [canon(relative(REPO, r.resolvedFileName).split(sep).join('/'))];
    });
  }

  it('imports nothing from the Inzhur feed hook', () => {
    const modules = reached();
    // The resolver finds the screen's own imports, so the absence below is not for want of it.
    expect(modules).toContain(canon('src/hooks/slices.ts'));
    expect(modules).not.toContain(canon('src/hooks/useInzhurAssets.ts'));
  });
});
