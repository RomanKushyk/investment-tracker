import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { COLOR_KEYS } from '@quirenote/core/colors';
import { SEED_ASSETS } from '@quirenote/core/seed';

import {
  ASSET_SLOTS,
  channels,
  composite,
  declared,
  declaredHex,
  declaredIn,
  glassPlanes,
  rowPlanes,
  knobTintOf,
  mixOf,
  ratio,
  resolve,
  ruleBody,
  stripCss,
  themeBlocks,
} from './__fixtures__/palette';
import { TD } from './components/ui/table-anatomy';

// THE PALETTE HAS THREE COPIES OF ONE VALUE, AND TWO OF THEM ARE NOT CSS. `--color-page` is
// duplicated in `src/app/theme.ts`'s `CHROME` map, which writes the `theme-color` meta, and
// in `index.html`'s seed that the map overwrites. NEITHER CAN BE REACHED FROM A STYLESHEET —
// the browser chrome does not follow a custom property — so the duplication is necessary and
// was guarded by nothing at all: a palette could move underneath them and the only symptom
// would be a seam where the app meets the browser, in one theme, on one device.
//
// So the assertion is not "CHROME holds these hexes" but "CHROME holds whatever `index.css`
// holds", which survives the next re-valuing without an edit here.
//
// The second half is a MIGRATION GUARD AND ITS LIST IS CLOSED — a record of the parchment
// migration and of the #745 retirement, not a register to append to. The way a re-valuing goes
// wrong is not a missing name, which `floating-edges.test.ts` catches, but a value left behind
// in a declaration or in a sentence about one.
//
// The colour maths and token readers are the shared `__fixtures__/palette.ts`; the TypeScript
// reader below is a copy, held to one text by `ts-reader-census.test.ts`.
const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, rel), 'utf8');

/** The complement of `stripCss` — every comment body, and nothing else. Same
 *  quote-awareness, for the same reason. */
function cssProse(source: string): string {
  let out = '';
  let quote = '';
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end === -1) throw new Error('index.css has an unterminated /* comment');
      out += `${source.slice(i + 2, end)}\n`;
      i = end + 1;
    }
  }
  return out;
}

/** `CHROME` is read through this and nothing else here is: the retired-hex sweep below reads
 *  `FILES` raw on purpose.
 *
 *  Copied SIGNATURE AND ALL rather than imported:
 *  `ts-reader-census.test.ts` holds every copy to one text. */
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

const FILES = {
  'src/index.css': read('index.css'),
  'src/app/theme.ts': read('app/theme.ts'),
  'index.html': read('../index.html'),
} as const;

const CSS = stripCss(FILES['src/index.css'], 'index.css');
const BLOCKS = themeBlocks(CSS);

/** The two values `CHROME` holds, read as source text — this file must not
 *  import from the app, whose module graph pulls React in for one object. */
function chrome(): { light: string; dark: string } {
  const body = stripTs(read('app/theme.ts'), 'app/theme.ts').match(
    /const CHROME[^=]*=\s*\{([^}]*)\}/,
  );
  expect(body, 'CHROME is no longer an object literal in theme.ts').not.toBeNull();
  const pick = (key: string) => {
    const m = body![1].match(new RegExp(`${key}:\\s*'(#[0-9a-fA-F]{6})'`));
    expect(m, `CHROME.${key} is not a hex literal`).not.toBeNull();
    return m![1].toLowerCase();
  };
  return { light: pick('light'), dark: pick('dark') };
}

describe('the browser chrome mirrors `--color-page`, in both themes', () => {
  it('`CHROME` holds what `index.css` holds, and is not its own source', () => {
    expect(chrome().light, 'CHROME.light vs @theme --color-page').toBe(
      declaredHex(BLOCKS, 'light', 'page'),
    );
    expect(chrome().dark, 'CHROME.dark vs the dark --color-page').toBe(
      declaredHex(BLOCKS, 'dark', 'page'),
    );
  });

  // The seed is what paints before `useTheme` runs, so a stale one is a flash of
  // the OLD palette on every cold load — the failure the boot script exists to
  // prevent, reintroduced one meta tag lower.
  it('the `index.html` seed is the light `--color-page`', () => {
    const m = FILES['index.html'].match(/<meta name="theme-color" content="(#[0-9a-fA-F]{6})"/);
    expect(m, 'the theme-color meta is gone or is no longer a hex').not.toBeNull();
    expect(m![1].toLowerCase()).toBe(declaredHex(BLOCKS, 'light', 'page'));
  });
});

// EVERY VALUE THE PARCHMENT PALETTE REPLACED: the whole of the previous palette as it was
// declared, plus the two chrome mirrors of the old `page`. Two hexes came through unchanged
// and are therefore absent. It also holds the eleven values only the sidebar's wall tokens and
// the switch's track held, which left the theme with those tokens (#745).
const RETIRED = [
  '#0d0d0c',
  '#0f0f11',
  '#131312',
  '#141416',
  '#161515',
  '#1c1a1c',
  '#1c1c1f',
  '#1c1c20',
  '#20272d',
  '#22301f',
  '#232327',
  '#26232a',
  '#26262a',
  '#2a2a2e',
  '#33261d',
  '#332714',
  '#333338',
  '#33333a',
  '#3a211b',
  '#3d3d42',
  '#4a4650',
  '#4a4a55',
  '#4c5a48',
  '#525c64',
  '#5c7355',
  '#5c7f53',
  '#5f5e5a',
  '#693f35',
  '#696865',
  '#6b5527',
  '#6d5a53',
  '#6e6d6a',
  '#6f8567',
  '#747169',
  '#84827d',
  '#8b8a90',
  '#8ba283',
  '#8f6b33',
  '#8fb184',
  '#96959b',
  '#98a3ad',
  '#9b9a96',
  '#9dbb93',
  '#a3a19b',
  '#a8695a',
  '#a8b6c2',
  '#a9c79f',
  '#adaba5',
  '#b3b2ae',
  '#b3c1cd',
  '#b9cdb4',
  '#c2a189',
  '#c4c3c0',
  '#cfcecb',
  '#d1a55f',
  '#d6cdbf',
  '#d8b394',
  '#d9907e',
  '#dcbb80',
  '#dcd3c5',
  '#dedcd8',
  '#e0bfa4',
  '#e1d9cc',
  '#e3eadf',
  '#e4e8eb',
  '#e5a996',
  '#e8e1d6',
  '#e8e7e4',
  '#e9e8e6',
  '#efe4e0',
  '#f0cec7',
  '#f0e6cb',
  '#f3eee6',
  '#f6f5f3',
  '#ffffff',
] as const;

/** A declaration of Google's button family, whole, and nothing around it. */
const GOOGLE = /^[ \t]*--color-google-btn-[a-z]+: #[0-9a-f]{6};\r?$/gm;
/** The light glass rim's white, as one whole declaration (glass-light.md § Signed). */
const GLASS_RIM = /^[ \t]*--color-glass-rim: #ffffff;\r?$/gm;
/** The white a share is printed in on a dark asset fill, as one whole declaration per theme
 *  (charts.md § Signed › Forms, A3: "near-black or white"). */
const ON_FILL_LIGHT = /^[ \t]*--color-on-fill-light: #ffffff;\r?$/gm;

describe('the palette and its two mirrors carry no retired value', () => {
  // COMMENTS INCLUDED, DELIBERATELY: `index.css` argues from its own hexes beside nearly
  // every token, so a comment left behind states something false about the file it sits in —
  // the form this migration was always going to rot in.
  //
  // THE THREE FILES ARE THE WHOLE SCOPE, and the title says so rather than claiming the
  // repo. Widening the sweep onto the mark's own files is deliberately NOT done here: the
  // owner ruled it its own issue, since it guards a different thing from the palette's two
  // mirrors. `mark.test.ts` keeps those honest meanwhile, reading their colours out of
  // `index.css` rather than freezing them.
  it.each(Object.keys(FILES) as (keyof typeof FILES)[])('%s holds none of them', (file) => {
    const source = FILES[file]
      .toLowerCase()
      .replace(GOOGLE, '')
      .replace(GLASS_RIM, '')
      .replace(ON_FILL_LIGHT, '');
    const found = RETIRED.filter((hex) => source.includes(hex));
    expect(found, `${file} still carries retired values`).toEqual([]);
  });

  // GOOGLE'S FAMILY IS NOT THE PALETTE
  // (`docs/superpowers/specs/2026-11-05-layout-refresh/signed-out.md` § Signed): its light fill is
  // the white the parchment palette retired, so its declarations alone leave the sweep — three per
  // theme.
  it('leaves out Google’s own three per theme, and nothing else', () => {
    expect(FILES['src/index.css'].toLowerCase().match(GOOGLE)).toHaveLength(6);
  });

  // THE GLASS RIM IS WHITE IN LIGHT (glass-light.md § Signed), the value the parchment palette
  // retired: that one declaration leaves the sweep, and no other white does.
  it('leaves out the light glass rim’s white, once', () => {
    expect(FILES['src/index.css'].toLowerCase().match(GLASS_RIM)).toHaveLength(1);
  });

  // IS THE SWEEP ACTUALLY LOOKING? An absence guard passes on a tree where nothing is left
  // to find, and this one is already there: no value in `RETIRED` appears in any of the
  // three files. A positive control held OUTSIDE the swept set is what keeps the needles
  // provably live, the pattern `infra/src/__fixtures__/retired-lifetime-prose.txt` set. A
  // `.txt` because the same words in a swept file would make the control the first offender.
  it('is actually looking — every retired value still matches the record', () => {
    const record = read('__fixtures__/retired-palette-prose.txt').toLowerCase();
    expect(RETIRED.filter((hex) => !record.includes(hex))).toEqual([]);
  });
});

// THE VALUES WAVE 20 REPLACED THAT NO TOKEN KEEPS, a second closed list beside `RETIRED`
// (`open-values-charts-type.md` § Signed, «The retired list»). A value that came through under
// another token — `accent`, `info`, `logo-outline`, the payouts, the sidebar's — is absent.
const REPLACED_BY_WAVE_20 = [
  '#ebe2d9',
  '#6f6b70',
  '#e8e4e0',
  '#686569',
  '#342e2b',
  '#292829',
  '#918f8d',
] as const;

describe('the palette and its two mirrors carry no value wave 20 replaced', () => {
  // Comments included, for `RETIRED`'s reason.
  it.each(Object.keys(FILES) as (keyof typeof FILES)[])('%s holds none of them', (file) => {
    const source = FILES[file].toLowerCase();
    expect(REPLACED_BY_WAVE_20.filter((hex) => source.includes(hex))).toEqual([]);
  });

  // The list's own rule: a value a live token holds came through, so it cannot be on it.
  it('names no value a live token declares', () => {
    const live = new Set(
      [BLOCKS.light, BLOCKS.dark].flatMap((block) =>
        [...block.matchAll(/--color-([a-z0-9-]+):/g)]
          .map((m) => declaredIn(block, m[1])!.toLowerCase())
          .filter((value) => /^#[0-9a-f]{6}$/.test(value)),
      ),
    );
    expect(live.size, 'the reader found no declared hex').toBeGreaterThan(100);
    expect(REPLACED_BY_WAVE_20.filter((hex) => live.has(hex))).toEqual([]);
  });

  // The positive control, held outside the swept set: the signed line that lists them.
  it('is actually looking — every value still matches the signed record', () => {
    const record = read(
      '../docs/superpowers/specs/2026-11-05-layout-refresh/open-values-charts-type.md',
    ).toLowerCase();
    expect(REPLACED_BY_WAVE_20.filter((hex) => !record.includes(hex))).toEqual([]);
  });
});

// THE C3 VALUES WAVE 33 REPLACED THAT NO TOKEN KEEPS, a third closed list
// (`asset-palette-parchment.md` § Signed, «Records superseded»): all forty-eight, main, tint and
// tint-text per slot and theme, since none came through.
const REPLACED_BY_WAVE_33 = [
  '#ad811f',
  '#ece2ce',
  '#805c03',
  '#b78a2c',
  '#392f1e',
  '#ca9c42',
  '#973e28',
  '#e8d8cf',
  '#9b4630',
  '#9f452f',
  '#34211e',
  '#e58870',
  '#4f8dcc',
  '#dde4e9',
  '#2766a2',
  '#5897d6',
  '#263140',
  '#6aaaea',
  '#7f447b',
  '#e5d9dc',
  '#854a81',
  '#874b82',
  '#2f222f',
  '#cc8bc5',
  '#8b9026',
  '#e7e5cf',
  '#656902',
  '#949932',
  '#32321f',
  '#a6ac4c',
  '#9b334e',
  '#e9d6d5',
  '#9a4156',
  '#a33a55',
  '#351f26',
  '#e48396',
  '#049d9d',
  '#d1e7e2',
  '#036f6f',
  '#0da7a7',
  '#173536',
  '#34baba',
  '#1a7031',
  '#d4e0d1',
  '#206f33',
  '#247738',
  '#1b2b20',
  '#6db979',
] as const;

describe('the palette and its two mirrors carry no C3 value wave 33 replaced', () => {
  // Comments included, for `RETIRED`'s reason.
  it.each(Object.keys(FILES) as (keyof typeof FILES)[])('%s holds none of them', (file) => {
    const source = FILES[file].toLowerCase();
    expect(REPLACED_BY_WAVE_33.filter((hex) => source.includes(hex))).toEqual([]);
  });

  it('names no value a live token declares', () => {
    const live = new Set(
      [BLOCKS.light, BLOCKS.dark].flatMap((block) =>
        [...block.matchAll(/--color-([a-z0-9-]+):/g)]
          .map((m) => declaredIn(block, m[1])!.toLowerCase())
          .filter((value) => /^#[0-9a-f]{6}$/.test(value)),
      ),
    );
    expect(live.size, 'the reader found no declared hex').toBeGreaterThan(100);
    expect(REPLACED_BY_WAVE_33.filter((hex) => live.has(hex))).toEqual([]);
  });

  // The positive control, held outside the swept set: C3's signed table in `palette.md`.
  it('is actually looking — every value still matches the signed record', () => {
    const record = read(
      '../docs/superpowers/specs/2026-11-05-layout-refresh/palette.md',
    ).toLowerCase();
    expect(new Set(REPLACED_BY_WAVE_33).size).toBe(48);
    expect(REPLACED_BY_WAVE_33.filter((hex) => !record.includes(hex))).toEqual([]);
  });
});

/* ─────────── the figures `index.css` records beside its values ─────────── */

// A FIGURE LIVES IN A TEST OR NOT AT ALL, and *Design pipeline* pulls the other way for one
// class of figure — anything still under the bar carries "its reason or its open issue where
// the value is declared" — so `index.css` keeps the recorded shortfalls in prose beside the
// tokens. This block is what stops that prose rotting: every number the stylesheet states
// about a pair is recomputed here from the values it declares.
//
// These are DESCRIPTIVE, not floors. Each is a reading the owner ruled on or a recorded margin,
// so a change to any of them is a palette decision that cannot happen quietly.
describe('the recorded readings still read as recorded', () => {
  const RECORDED: [string, keyof typeof BLOCKS, string, string, number][] = [
    // The four the owner ruled on: the values stand and the figures are recorded.
    [
      'accent on panel, under 4.5 — its usage rule makes it every link in light',
      'light',
      'accent',
      'panel',
      4.445,
    ],
    ['warn from accent — a caution and the brand are one colour', 'light', 'warn', 'accent', 1.013],
    // THE VERSION AND THE LEGAL LINKS' DOT on the floating panel's opaque `card` fallback. Recorded
    // and not repaired — a second grey for one caption is the re-mint the palette forbids.
    ['sb-label on the panel card — the version, light', 'light', 'sb-label', 'card', 3.689],
    ['sb-label on the panel card — the version, dark', 'dark', 'sb-label', 'card', 3.936],
    // The asset mains under 3 : 1 on `card`, under the relief rule: every place an asset colour
    // appears also names the asset (`asset-palette-parchment.md` § Signed).
    ['c6 on card — rose, light', 'light', 'c6', 'card', 2.032],
    ['c8 on card — moss, light', 'light', 'c8', 'card', 1.988],
    // Four places, so the pin sits on the reading (2.93492), not on a half-way 2.935.
    ['c2 on card — bronze, dark', 'dark', 'c2', 'card', 2.9349],
    ['c6 on card — rose, dark', 'dark', 'c6', 'card', 2.621],
  ];

  // The eight the sheet prints beside the tokens; the set is frozen rather than derived, so a
  // figure added to or removed from the stylesheet has to move this list with it.
  const STATED_IN_THE_SHEET = [
    'accent on panel, under 4.5 — its usage rule makes it every link in light',
    'warn from accent — a caution and the brand are one colour',
    'sb-label on the panel card — the version, light',
    'sb-label on the panel card — the version, dark',
    'c6 on card — rose, light',
    'c8 on card — moss, light',
    'c2 on card — bronze, dark',
    'c6 on card — rose, dark',
  ];

  // TO TWO DECIMALS, against the reading rather than the rounded figure the prose prints.
  // ONE DECIMAL CANNOT FAIL FOR ANY PAIR: a contrast ratio floors at 1.0, so
  // `toBeCloseTo(1.01, 1)` accepts anything under 1.06 and the warn/accent collision would
  // have been guarded by nothing.
  it.each(RECORDED)('%s', (_label, block, a, b, expected) => {
    expect(ratio(resolve(BLOCKS, block, a), resolve(BLOCKS, block, b))).toBeCloseTo(expected, 2);
  });

  // A SHORTFALL WITH NO FIGURE: the knob is translucent over a well that takes whatever plane
  // is behind it, so there is no one pair to compute. The prose is what is pinned, at the utility.
  it('the glass knob states its missing 3 : 1 boundary against the well, where it is declared', () => {
    const comment = FILES['src/index.css'].match(
      /\/\*((?:[^*]|\*(?!\/))*)\*\/\s*@utility glass-knob \{/,
    )?.[1];
    expect(comment, 'no comment sits on `@utility glass-knob`').toBeTruthy();
    const prose = comment!.replace(/\s+/g, ' ');
    for (const part of ['no 3 : 1 boundary', 'well', '1.4.11', 'owner accepted'])
      expect(prose).toContain(part);
  });

  // AND THE OTHER HALF OF THAT SENTENCE, which was asserted by nothing: the block above
  // recomputes what the sheet states, but never checked the sheet still states it. The
  // stylesheet prints these to two decimals, so a reading is "stated" when its own rounding
  // appears IN A COMMENT — the declarations carry decimals of their own and would match by
  // accident. All eight are stated; the set is frozen, so deleting one or reverting
  // one to an older figure moves it and reddens here.
  it('index.css still states the readings it records, beside the tokens', () => {
    const stated = RECORDED.filter(([, , , , expected]) =>
      cssProse(FILES['src/index.css']).includes(expected.toFixed(2)),
    ).map(([label]) => label);
    expect(stated).toEqual(STATED_IN_THE_SHEET);
  });

  // NOT a shortfall — the opposite, and that is why it needs pinning: `warn` clears 1.4.3 on
  // the binding plane by a hair, so a nudge to EITHER token in EITHER direction puts the
  // Σ≠100 pill and every stale chip under the bar.
  it('keeps `warn` above 4.5 on `panel`, where it has 0.003 to spare', () => {
    expect(
      ratio(resolve(BLOCKS, 'light', 'warn'), resolve(BLOCKS, 'light', 'panel')),
    ).toBeGreaterThanOrEqual(4.5);
  });

  // THE LOGO'S EDGES, a floor rather than readings: WCAG 1.4.11 asks 3 : 1 of a graphic that
  // identifies — the plate on the signed-out page, the «q» on the plate.
  it.each([
    ['logo-outline', 'page', 'light'],
    ['logo-outline', 'page', 'dark'],
    ['card', 'logo-outline', 'light'],
    ['card', 'logo-outline', 'dark'],
  ] as [string, string, keyof typeof BLOCKS][])(
    '`%s` clears 3 : 1 on `%s` in %s',
    (a, b, block) => {
      expect(ratio(resolve(BLOCKS, block, a), resolve(BLOCKS, block, b))).toBeGreaterThanOrEqual(3);
    },
  );

  // The plate is the brand (*Brand*), so this identity is the decision, not a coincidence: a
  // session that separates them should have to delete a line here and say so.
  it.each(['light', 'dark'] as const)('`accent` is still `logo-outline` in %s', (block) => {
    expect(resolve(BLOCKS, block, 'accent')).toBe(resolve(BLOCKS, block, 'logo-outline'));
  });

  // The floor on the plane the gates were run on, a closed set: wave 33 signs rose and moss under
  // it in light, bronze and rose in dark, each recorded above; no other slot may join them.
  const RELIEF_ON_CARD = ['light c6', 'light c8', 'dark c2', 'dark c6'];
  it('takes the relief rule on `card` for exactly the signed slots', () => {
    const under = (['light', 'dark'] as const).flatMap((block) =>
      ASSET_SLOTS.filter(
        (slot) => ratio(resolve(BLOCKS, block, slot), resolve(BLOCKS, block, 'card')) < 3,
      ).map((slot) => `${block} ${slot}`),
    );
    expect(under).toEqual(RELIEF_ON_CARD);
  });

  // THE PLANES THE MARKS ARE PAINTED ON, 1.4.11's adjacent colour: a dot and the share bar on the
  // glass `Card` (its least plane, as `glass-surfaces.test.ts` reads text), /allocation's bars on
  // their `hairline` track, /attributes' bars on `bg-ink/8` over the glass, /portfolio's dot on a
  // table row's zebra and hover veil over the glass. Each slot's least reading across them is
  // recorded, under the relief rule.
  const AT_LEAST: [keyof typeof BLOCKS, string, number][] = [
    ['light', 'c1', 2.267],
    ['light', 'c4', 2.611],
    ['light', 'c6', 1.519],
    ['light', 'c7', 2.442],
    ['light', 'c8', 1.486],
    ['dark', 'c2', 1.957],
    ['dark', 'c3', 2.502],
    ['dark', 'c6', 1.748],
    ['dark', 'c8', 2.052],
  ];
  const least = (block: keyof typeof BLOCKS, slot: string) => {
    const glass = glassPlanes(CSS, block);
    const ink = channels(resolve(BLOCKS, block, 'ink'));
    const veil = (alpha: number, plane: string) => composite({ ch: ink, alpha }, plane);
    const planes = [
      ...glass,
      resolve(BLOCKS, block, 'hairline'),
      ...glass.map((plane) => veil(0.08, plane)),
      ...rowPlanes(CSS, block, TD),
    ];
    return Math.min(...planes.map((plane) => ratio(resolve(BLOCKS, block, slot), plane)));
  };

  it.each(AT_LEAST)('in %s, `%s` reads %d on its least plane', (block, slot, expected) => {
    expect(least(block, slot)).toBeCloseTo(expected, 2);
  });

  it('records every slot under 3 : 1 on its least plane, and no other', () => {
    const under = (['light', 'dark'] as const).flatMap((block) =>
      ASSET_SLOTS.filter((slot) => least(block, slot) < 3).map((slot) => `${block} ${slot}`),
    );
    expect(under).toEqual(AT_LEAST.map(([block, slot]) => `${block} ${slot}`));
  });

  // Against the computed reading, not the literal: a token nudge that moves the rounding is caught.
  it('index.css states each least reading beside the tokens', () => {
    const prose = cssProse(FILES['src/index.css']);
    expect(
      AT_LEAST.filter(([block, slot]) => !prose.includes(least(block, slot).toFixed(2))),
    ).toEqual([]);
  });

  // THE TARGET TICK on /allocation's bars: a 2 px `ink` mark across an asset's fill, which is its
  // adjacent colour where they cross. Under the relief rule: the target also prints beside the bar.
  const UNDER_THE_TICK: [keyof typeof BLOCKS, string, number][] = [
    ['light', 'c2', 2.092],
    ['light', 'c3', 2.581],
    ['dark', 'c1', 2.652],
    ['dark', 'c4', 2.61],
    ['dark', 'c7', 2.453],
  ];
  const tick = (block: keyof typeof BLOCKS, slot: string) =>
    ratio(resolve(BLOCKS, block, 'ink'), resolve(BLOCKS, block, slot));

  it.each(UNDER_THE_TICK)('in %s, the `ink` tick on `%s` reads %d', (block, slot, expected) => {
    expect(tick(block, slot)).toBeCloseTo(expected, 2);
  });

  it('records every slot under 3 : 1 against the tick, and no other', () => {
    const under = (['light', 'dark'] as const).flatMap((block) =>
      ASSET_SLOTS.filter((slot) => tick(block, slot) < 3).map((slot) => `${block} ${slot}`),
    );
    expect(under).toEqual(UNDER_THE_TICK.map(([block, slot]) => `${block} ${slot}`));
  });

  // In its own theme's comment over the slots: dark `c4`'s 2.61 is also light `c4`'s least
  // reading, so a search of the whole sheet would pass with the dark figure gone.
  it('index.css states each tick reading over its own theme’s asset tokens', () => {
    const css = FILES['src/index.css'];
    const dark = css.indexOf("[data-theme='dark'] {");
    const over = [...css.matchAll(/\/\*((?:[^*]|\*(?!\/))*)\*\/\s*--color-c1:/g)];
    expect(over.map((m) => m.index! < dark)).toEqual([true, false]);
    const prose = { light: over[0][1], dark: over[1][1] };
    expect(
      UNDER_THE_TICK.filter(
        ([block, slot]) => !prose[block].includes(tick(block, slot).toFixed(2)),
      ),
    ).toEqual([]);
  });
});

// AN ASSET IS NOT THE BRAND, THE INFORMATIONAL RANK OR A PAYOUT (`palette.md`, «Decoupled, values
// kept»): re-valuing a slot must move none of them, so no value is shared, in either theme.
describe('the asset slots share no value with accent, info or the payouts', () => {
  const OTHERS = [
    'accent',
    'info',
    'info-tint',
    'info-tint-text',
    'payout-dividend',
    'payout-dividend-tint',
    'payout-dividend-tint-text',
    'payout-coupon',
    'payout-coupon-tint',
    'payout-coupon-tint-text',
  ];
  const asset = (block: keyof typeof BLOCKS) =>
    new Set(
      ASSET_SLOTS.flatMap((slot) =>
        ['', '-tint', '-tint-text'].map((part) => resolve(BLOCKS, block, slot + part)),
      ),
    );

  it.each(
    (['light', 'dark'] as const).flatMap((block) => OTHERS.map((name) => [name, block] as const)),
  )('`%s` in %s equals no asset value', (name, block) => {
    expect(asset(block).has(resolve(BLOCKS, block, name))).toBe(false);
  });
});

// WAVE 33'S PALETTE, `asset-palette-parchment.md` § Signed: slot, then main, tint, tint-text and
// label per theme. The label is an alias of an on-fill token, so it is read resolved.
describe('the eight asset slots hold their signed values', () => {
  const W33: Record<(typeof ASSET_SLOTS)[number], { light: string[]; dark: string[] }> = {
    c1: {
      light: ['#cc793a', '#efdccb', '#9a4e00', '#1c1a19'],
      dark: ['#ca7c68', '#47322e', '#db8c77', '#1c1a19'],
    },
    c2: {
      light: ['#7b3e05', '#dfd0c0', '#884a17', '#ffffff'],
      dark: ['#9b4e00', '#3b2613', '#cf7e41', '#ffffff'],
    },
    c3: {
      light: ['#00628c', '#c6d8db', '#00628b', '#ffffff'],
      dark: ['#007baf', '#123241', '#3d9fd5', '#ffffff'],
    },
    c4: {
      light: ['#767ec1', '#dedde6', '#565c9c', '#1c1a19'],
      dark: ['#9289cf', '#383549', '#a199e0', '#1c1a19'],
    },
    c5: {
      light: ['#5e7200', '#d9dbbf', '#526400', '#ffffff'],
      dark: ['#898700', '#363513', '#a2a130', '#1c1a19'],
    },
    c6: {
      light: ['#de99c8', '#f3e3e7', '#91527f', '#1c1a19'],
      dark: ['#7c497e', '#332534', '#b57eb7', '#ffffff'],
    },
    c7: {
      light: ['#009987', '#c6e3da', '#006d60', '#1c1a19'],
      dark: ['#00a998', '#123e3b', '#23b5a3', '#1c1a19'],
    },
    c8: {
      light: ['#a2b96f', '#e7e9d5', '#5a6d24', '#1c1a19'],
      dark: ['#00754d', '#123027', '#46a378', '#ffffff'],
    },
  };

  // `declaredHex` refuses an alias, so a main, tint or tint-text is a literal of the slot's own.
  it.each(
    ASSET_SLOTS.flatMap((slot) =>
      (['light', 'dark'] as const).flatMap((block) =>
        ['', '-tint', '-tint-text'].map((part, i) => [slot + part, block, W33[slot][block][i]]),
      ),
    ),
  )('`%s` in %s is %s', (name, block, hex) => {
    expect(declaredHex(BLOCKS, block as keyof typeof BLOCKS, name)).toBe(hex);
  });

  it.each(
    ASSET_SLOTS.flatMap((slot) =>
      (['light', 'dark'] as const).map((block) => [`${slot}-label`, block, W33[slot][block][3]]),
    ),
  )('`%s` in %s resolves to %s', (name, block, hex) => {
    expect(resolve(BLOCKS, block as keyof typeof BLOCKS, name)).toBe(hex);
  });

  // Only for the keys `SERIES` paints: Tailwind prunes an alias nothing reads
  // (`tailwind-sources.test.ts`), so a slot's aliases arrive with its `SERIES` entry.
  it('declares the `chart-` aliases of every slot `SERIES` paints', () => {
    for (const slot of COLOR_KEYS)
      for (const part of ['', '-tint', '-tint-text', '-label'])
        expect(CSS).toContain(`--color-chart-${slot}${part}: var(--color-${slot}${part});`);
  });
});

// THE KEYS ARE ORDINAL (`asset-palette-parchment.md` § The keys are ordinal): any asset may take any
// slot, so a token named after a holding lies about every asset that is not it. The seed's ids are
// the holding names this guard reads.
describe('no colour token is named after a holding', () => {
  it('declares no custom property with a seed asset’s id in its name', () => {
    const names = [...CSS.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]);
    expect(names.length, 'the census found no declaration').toBeGreaterThan(100);
    const ids = SEED_ASSETS.map((asset) => asset.id);
    expect(names.filter((name) => name.split('-').some((part) => ids.includes(part)))).toEqual([]);
  });
});

/** Every TypeScript source under `src/` but the tests: the code a utility class is named from. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [full] : [];
  });
}

// Every Tailwind colour utility, the sided borders and the ring's offset included. A bare `-c1`
// would take any name that ends so, a colour or not.
const UTILITY =
  '(?:bg|text|border(?:-[trblxyse])?|fill|stroke|ring(?:-offset)?|outline|from|via|to|decoration|shadow|divide|accent|caret|placeholder)';

/** A utility or a custom property that names the token. The lookahead keeps `warn-tint` out of
 *  `warn-tint-text`; a modifier or an opacity (`hover:bg-x`, `bg-x/50`) still matches. */
const readsToken = (name: string) =>
  new RegExp(`\\b${UTILITY}-${name}(?![\\w-])|--color-${name}(?![\\w-])`);

const root = join(here, '..');
/** The code of every source under `src/` and `packages/core/src`, comments cut, each file by its
 *  path from the repository root. */
const code = () =>
  [...sources(here), ...sources(join(root, 'packages/core/src'))].map((file) => ({
    file: file.slice(root.length + 1).replace(/\\/g, '/'),
    text: stripTs(readFileSync(file, 'utf8'), file),
  }));

// THE LOGO IS A PLATE AND A «q» (*Brand*), two tokens per theme, so the pill tokens are gone. Their
// hexes cannot join `RETIRED`: `c1` and `accent-pressed` still hold them.
describe('the logo’s retired pill tokens are gone', () => {
  // The code through the canonical reader, so a comment that mentions them is not a consumer;
  // the stylesheet raw, its prose included. The favicon and the touch-icon script hold the logo
  // as hexes, which `mark.test.ts` pins against the two tokens left.
  it('no source names them, and the stylesheet does not mention them', () => {
    const files = sources(here);
    expect(files.length, 'the sweep found nothing to read').toBeGreaterThan(100);
    expect(
      files.filter((file) => stripTs(readFileSync(file, 'utf8'), file).includes('logo-pill')),
    ).toEqual([]);
    expect(FILES['src/index.css']).not.toContain('logo-pill');
  });
});

// THE TOKENS THE LAYOUT REFRESH STOPPED PAINTING LEAVE THE THEME, once nothing reads them (#745):
// the rail's wall and its furniture (rail-and-account-foot.md § Signed), the switch's track and
// edge (controls.md § Signed, S2 and F2; controls-and-overlays.md § Signed › Tokens). Their hexes
// joined `RETIRED`, which keeps them from coming back as a literal.
const RETIRED_TOKENS = [
  'sb-bg',
  'sb-field',
  'sb-footer-bg',
  'sb-divider',
  'sb-border',
  'sb-item-active-bg',
  'switch-track',
  'switch-border',
] as const;

describe('the tokens the layout refresh stopped painting are gone (#745)', () => {
  // `CSS` is stripped, so a comment that names one is not a reader.
  it.each(RETIRED_TOKENS)(
    '`%s` is declared in neither theme block, nor read by the sheet',
    (name) => {
      expect(declaredIn(BLOCKS.light, name), 'declared in @theme').toBeUndefined();
      expect(declaredIn(BLOCKS.dark, name), 'declared in the dark block').toBeUndefined();
      expect(CSS).not.toMatch(readsToken(name));
    },
  );

  it('no source under src/ reads one', () => {
    const files = code();
    expect(files.length, 'the sweep found nothing to read').toBeGreaterThan(100);
    expect(
      files
        .filter(({ text }) => RETIRED_TOKENS.some((name) => readsToken(name).test(text)))
        .map(({ file }) => file),
    ).toEqual([]);
  });

  // The `ink` track's override went with the `ink` tracks (controls.md § Signed, F2).
  it('leaves no `[data-filled-track]` rule or attribute', () => {
    expect(CSS).not.toContain('data-filled-track');
    expect(
      code()
        .filter(({ text }) => text.includes('data-filled-track'))
        .map(({ file }) => file),
    ).toEqual([]);
  });
});

// A TOKEN STAYS DECLARED ONLY WHILE A SIGNED CONSUMER REMAINS. The spec retires `warn-tint`,
// `warn-tint-text` and `panel-border` from named sites and has the implementation confirm each is
// unused before the token goes (controls-and-overlays.md § Signed › Tokens), and other signed
// lines still read them, so this list is closed and runs both ways, as the asset `SITES` does: a
// new reader fails, and so does a listed file that stops reading one. A token whose list empties
// leaves the theme in the same branch.
const CONSUMERS: Record<'warn-tint' | 'warn-tint-text' | 'panel-border', string[]> = {
  'warn-tint': [
    // The warnings block (notices-and-toasts.md § Signed, «Blocks that stay tinted»).
    'src/screens/settings/ImportDialog.tsx',
  ],
  'warn-tint-text': [
    // The window line once the period is clamped (loading-and-compositions.md § Signed).
    'src/components/ui/PeriodControl.tsx',
    // The coverage count (navigation-map.md, /archive).
    'src/screens/archive/Coverage.tsx',
    // K2's empty-day figure (super-admin.md § Signed).
    'src/screens/archive/Figures.tsx',
    'src/screens/settings/ImportDialog.tsx',
  ],
  'panel-border': [
    // The total's rule as a card, below md (tables.md § Signed, Rows).
    'src/components/ui/RecordCard.tsx',
    // The total's rule (tables.md § Signed, Rows).
    'src/screens/Portfolio.tsx',
  ],
};
const CONSUMED = Object.keys(CONSUMERS) as (keyof typeof CONSUMERS)[];

describe('`warn-tint`, `warn-tint-text` and `panel-border` are read only by their listed consumers', () => {
  it.each(CONSUMED)('`%s` is read in exactly its listed files', (name) => {
    const readers = code()
      .filter(({ text }) => readsToken(name).test(text))
      .map(({ file }) => file);
    expect(readers.sort()).toEqual(CONSUMERS[name]);
  });

  it.each(CONSUMED)('`%s` stays declared only while a consumer remains', (name) => {
    const declares = CONSUMERS[name].length > 0;
    expect(declaredIn(BLOCKS.light, name) !== undefined, '@theme').toBe(declares);
    expect(declaredIn(BLOCKS.dark, name) !== undefined, 'the dark block').toBe(declares);
  });

  // The sites the spec names read none of the three: the coupon pill, the stale lines, the
  // checkbox and its done state.
  const NAMED_SITES = [
    'src/screens/daily-quotes/CouponDueCard.tsx',
    'src/screens/daily-quotes/QuoteRow.tsx',
    'src/screens/AdminUsers.tsx',
    'src/components/ui/Checkbox.tsx',
  ];

  it('the named sites read none of them', () => {
    const files = code();
    expect(
      NAMED_SITES.filter((site) => !files.some(({ file }) => file === site)),
      'a named site is gone or moved',
    ).toEqual([]);
    expect(
      files
        .filter(({ file }) => NAMED_SITES.includes(file))
        .filter(({ text }) => CONSUMED.some((name) => readsToken(name).test(text)))
        .map(({ file }) => file),
    ).toEqual([]);
  });

  // The toast's edge is the glass's, and `field-border` left it. The close button's own edge is
  // not the toast's, so only the `toast:` class is read.
  it('the toast’s own class carries no `field-border`', () => {
    const toast = stripTs(read('app/AppToaster.tsx'), 'app/AppToaster.tsx').match(
      /toast: `([^`]*)`/,
    )?.[1];
    expect(toast, 'AppToaster no longer sets a `toast:` class').toBeDefined();
    expect(toast!.split(/\s+/).filter((cls) => /field-border/.test(cls))).toEqual([]);
  });
});

// IS THE GUARD ACTUALLY LOOKING? Every sweep above passes on a tree with nothing left to find.
// The plants are held OUTSIDE the swept set, in a `.txt` like `retired-palette-prose.txt`: one
// line per needle, so a needle that stops matching reddens here.
describe('the retired-token guard finds a planted name', () => {
  const PLANTS = read('__fixtures__/retired-token-plants.txt');

  it('every needle finds its plant', () => {
    for (const name of [...RETIRED_TOKENS, ...CONSUMED])
      expect(readsToken(name).test(PLANTS), name).toBe(true);
    expect(PLANTS).toContain('data-filled-track');
  });

  it('a needle does not cross into a longer name', () => {
    expect(readsToken('warn-tint').test('text-warn-tint-text')).toBe(false);
    expect(readsToken('sb-item-active-bg').test('text-sb-item-active')).toBe(false);
    expect(readsToken('sb-bg').test('bg-sb-bgx')).toBe(false);
  });
});

// THE FOCUS RING, AND THE TOKEN IS HALF OF IT: `:focus-visible` reads `focus`, an alias of
// the accent in both blocks. A focus indicator is bound by WCAG 1.4.11 at 3 : 1 against what
// it is drawn on, and the base rule is unqualified, so that is every plane the app has —
// including the WALL, where the rail's currency toggle lives.
//
// BOTH HALVES: a token is inert without the rule that reads it. Nothing else here would
// notice `--color-focus` being deleted, so the CSS half is what stops the arithmetic guarding
// a value no ring resolves.
describe('the focus ring is the accent, and clears 1.4.11 on every plane', () => {
  it.each(['light', 'dark'] as const)('`focus` is declared in the %s block', (block) => {
    expect(
      BLOCKS[block],
      'the block declares no `focus` of its own. DECLARED, not merely resolvable: ' +
        '`resolve()` falls back to `@theme` for a name the dark block omits, so a light-only ' +
        'mint would pass every reading below',
    ).toContain('--color-focus:');
  });

  it.each(['light', 'dark'] as const)('`focus` is the accent in %s', (block) => {
    expect(
      resolve(BLOCKS, block, 'focus'),
      'the focus ring has been separated from the accent. The alias IS the decision, so ' +
        'that is a palette move and should cost a deleted line here plus a sentence',
    ).toBe(resolve(BLOCKS, block, 'accent'));
  });

  it.each([
    ['page', 'light'],
    ['card', 'light'],
    ['panel', 'light'],
    ['page', 'dark'],
    ['card', 'dark'],
    ['panel', 'dark'],
  ] as [string, keyof typeof BLOCKS][])('reads on `%s` in %s', (plane, block) => {
    expect(
      ratio(resolve(BLOCKS, block, 'focus'), resolve(BLOCKS, block, plane)),
    ).toBeGreaterThanOrEqual(3);
  });

  // #114: the sidebar's segments sit 2 apart, inside the ring's 4 px reach, so a ring can land on
  // its neighbour. The `card` halo fills the offset, so the ring's inner edge always reads on
  // `card`. Its outer edge reads on the well, the neighbour's knob, or, beside an end segment
  // whose padding is 3, 1 px of the ground: the floating panel's `card` fallback; never on an
  // accent fill.
  it.each(
    (['light', 'dark'] as const).flatMap((block) =>
      (['card'] as const).map((ground) => [block, ground] as const),
    ),
  )(
    'reads on the halo, the well, the knob and the ground of a sidebar segment in %s on %s',
    (block, plane) => {
      const focus = resolve(BLOCKS, block, 'focus');
      const ground = resolve(BLOCKS, block, plane);
      const well = composite(mixOf(BLOCKS, block, 'glass-well'), ground);
      const knob = composite(knobTintOf(BLOCKS, block), well);
      expect(ratio(focus, resolve(BLOCKS, block, 'card')), 'the halo').toBeGreaterThanOrEqual(3);
      expect(ratio(focus, well), 'the well').toBeGreaterThanOrEqual(3);
      expect(ratio(focus, knob), 'the knob').toBeGreaterThanOrEqual(3);
      expect(ratio(focus, ground), 'the ground past the well').toBeGreaterThanOrEqual(3);
    },
  );

  it('fills the whole offset with the halo, so the ring never touches the segment', () => {
    const rule = ruleBody(CSS, ':focus-visible');
    const offset = rule.match(/outline-offset:\s*(\d+)px/);
    const halo = rule.match(/--focus-halo:\s*0 0 0 (\d+)px var\(--color-card\)/);
    expect(offset, 'the base rule has no outline-offset').not.toBeNull();
    expect(halo, 'the base rule has no `card` halo').not.toBeNull();
    expect(+halo![1], 'the halo no longer reaches the ring').toBeGreaterThanOrEqual(+offset![1]);
  });

  it('declares the one `chart-` alias the capital chart resolves through', () => {
    // ONCE, in `@theme`, following the base token by `var()` — which is why
    // `floating-edges.test.ts`'s parity test filters `chart-` out, so nothing else asserts
    // it exists.
    //
    // ON THE STRIPPED TEXT, the point of asserting it here: this stylesheet argues from its
    // own token text on nearly every line, so a raw `toContain` is satisfied by a comment
    // quoting the declaration while the declaration itself is gone.
    expect(CSS).toContain('--color-chart-accent: var(--color-accent);');
    expect(
      CSS,
      'the area fades the accent itself (`charts.md` § Signed › Anatomy), so its tint alias ' +
        'has no reader',
    ).not.toContain('--color-chart-accent-tint');
    expect(
      CSS,
      'the gain pair is back beside the aliases that replaced it, leaving two answers for ' +
        'one line',
    ).not.toContain('--color-chart-pos');
  });

  // The ring under a chart's end and crosshair markers, and the crosshair and /yield's 0 % line
  // (`charts.md` § Signed › Anatomy). SVG paint reads the `chart-` names, as the pair above.
  it('declares the `chart-` aliases of the ring and the crosshair', () => {
    expect(CSS).toContain('--color-chart-card: var(--color-card);');
    expect(CSS).toContain('--color-chart-field-border: var(--color-field-border);');
  });

  it('keeps the rule that reads the token', () => {
    // It must name the TOKEN rather than the accent directly, or the alias is one the app
    // declares and nothing consumes.
    expect(ruleBody(CSS, ':focus-visible')).toMatch(/outline:\s*2px solid var\(--color-focus\)/);
  });
});

// A payout type is not an asset: its families alias the parchment (`palette.md`, «Decoupled, values
// kept»), so re-valuing `c1` or `c3` moves no payout.
describe('the payout families hold their signed values', () => {
  it.each([
    ['payout-dividend', 'light', '#b07a52'],
    ['payout-dividend-tint', 'light', '#efe6dc'],
    ['payout-dividend-tint-text', 'light', '#895f40'],
    ['payout-coupon', 'light', '#4a6178'],
    ['payout-coupon-tint', 'light', '#e3e3e1'],
    ['payout-coupon-tint-text', 'light', '#4a6178'],
    ['payout-dividend', 'dark', '#b07a52'],
    ['payout-dividend-tint', 'dark', '#2e2622'],
    ['payout-dividend-tint-text', 'dark', '#bb8157'],
    ['payout-coupon', 'dark', '#93a4b5'],
    ['payout-coupon-tint', 'dark', '#2a2c30'],
    ['payout-coupon-tint-text', 'dark', '#93a4b5'],
  ] as [string, keyof typeof BLOCKS, string][])('`%s` in %s is %s', (name, block, hex) => {
    expect(resolve(BLOCKS, block, name)).toBe(hex);
  });

  it('declares the `chart-` aliases the payout bars fill from', () => {
    expect(CSS).toContain('--color-chart-payout-dividend: var(--color-payout-dividend);');
    expect(CSS).toContain('--color-chart-payout-coupon: var(--color-payout-coupon);');
  });
});

// THE PARCHMENT IS THE APP'S OWN COLOURS, held as it stood before wave 20 re-valued the assets: the
// values the first three asset slots declared then, now primitives that only the app's tokens
// alias. The aliases are the decision — a token that takes a literal again can drift off it.
describe('the app keeps the parchment, under its own names', () => {
  const PARCHMENT: Record<string, { light: string; dark: string }> = {
    copper: { light: '#b07a52', dark: '#b07a52' },
    'copper-tint': { light: '#efe6dc', dark: '#2e2622' },
    'copper-tint-text': { light: '#895f40', dark: '#bb8157' },
    bronze: { light: '#8a5a3a', dark: '#d8b494' },
    slate: { light: '#4a6178', dark: '#93a4b5' },
    'slate-tint': { light: '#e3e3e1', dark: '#2a2c30' },
  };
  const ALIASES: [string, string][] = [
    ['accent', 'bronze'],
    ['logo-outline', 'bronze'],
    ['sb-item-active', 'bronze'],
    ['sb-indicator', 'bronze'],
    ['sb-icon-active', 'bronze'],
    ['sb-badge', 'bronze'],
    ['glow-1', 'bronze'],
    ['glow-4', 'bronze'],
    ['payout-dividend', 'copper'],
    ['payout-dividend-tint', 'copper-tint'],
    ['payout-dividend-tint-text', 'copper-tint-text'],
    ['glow-2', 'copper'],
    ['info', 'slate'],
    ['info-tint-text', 'slate'],
    ['payout-coupon', 'slate'],
    ['payout-coupon-tint-text', 'slate'],
    ['glow-3', 'slate'],
    ['info-tint', 'slate-tint'],
    ['payout-coupon-tint', 'slate-tint'],
  ];
  const THEMES = ['light', 'dark'] as const;

  it.each(
    THEMES.flatMap((block) =>
      Object.entries(PARCHMENT).map(([name, hex]) => [name, block, hex[block]] as const),
    ),
  )('`parchment-%s` in %s is %s', (name, block, hex) => {
    expect(declared(BLOCKS[block], `parchment-${name}`).toLowerCase()).toBe(hex);
  });

  it.each(THEMES.flatMap((block) => ALIASES.map(([token, p]) => [token, block, p] as const)))(
    '`%s` in %s is declared as the parchment’s %s',
    (token, block, primitive) => {
      expect(declared(BLOCKS[block], token)).toBe(`var(--color-parchment-${primitive})`);
    },
  );

  // A parchment hex is held once per theme, by its primitive; any other literal of it is a
  // token that slipped the alias.
  it.each(THEMES)('no other declaration in %s holds a parchment value as a literal', (block) => {
    const values = new Set(Object.values(PARCHMENT).map((hex) => hex[block]));
    const names = [...BLOCKS[block].matchAll(/--color-([a-z0-9-]+):/g)].map((m) => m[1]);
    expect(names.length, 'the census found no declaration').toBeGreaterThan(100);
    const offenders = names
      .filter((name) => !name.startsWith('parchment-'))
      .filter((name) => values.has(declaredIn(BLOCKS[block], name)!.toLowerCase()));
    expect(offenders).toEqual([]);
  });
});

// WAVE 33 LABELS AND TELLS ASSETS APART, AND NOTHING ELSE (the owner's ruling on #861; Cloudscape:
// "Don't use colors specific to data visualization for UI elements"). An asset token is read only
// where an asset is painted, so this list is closed: a new reader is a palette decision.
describe('only the asset paint sites read an asset colour', () => {
  const SLOT = 'c[1-8]';
  const READS = new RegExp(
    `\\b${UTILITY}-${SLOT}(?:-tint(?:-text)?|-label)?\\b` +
      `|--color-(?:chart-)?${SLOT}\\b|\\bSERIES\\b`,
  );
  const SITES = [
    'packages/core/src/colors.ts',
    'src/components/charts/AllocationBar.tsx',
    'src/components/charts/AssetLine.tsx',
    'src/components/charts/AttributeChart.tsx',
    'src/components/charts/YieldLines.tsx',
    'src/components/charts/YieldPanels.tsx',
    // The selector's swatches and dot (palette.md § Signed, D2).
    'src/components/forms/ColorField.tsx',
    'src/components/ui/AssetAvatar.tsx',
    'src/components/ui/ColorDot.tsx',
    'src/components/ui/ShareBar.tsx',
    'src/screens/Allocation.tsx',
  ];

  it('matches every colour utility a slot can be written in', () => {
    for (const cls of ['bg-c6-tint', 'border-l-c6', 'ring-offset-c7', 'accent-c5', 'caret-c1'])
      expect(READS.test(cls), cls).toBe(true);
    for (const text of ["'inzhur-c1'", 'bg-c9', 'text-c10'])
      expect(READS.test(text), text).toBe(false);
  });

  // Both directions in one: a reader off the list fails, and so does a listed site that no longer
  // reads one — the control that keeps the pattern looking.
  it('is read in exactly the listed sites', () => {
    const files = code();
    expect(files.length, 'the sweep found nothing to read').toBeGreaterThan(100);
    const readers = files.filter(({ text }) => READS.test(text)).map(({ file }) => file);
    expect(readers.sort()).toEqual(SITES);
  });

  // The parchment is read through the app's tokens, never by a component: its Tailwind utilities
  // exist only because `@theme` declares it.
  it('no source reads a parchment primitive directly', () => {
    const readers = code().filter(({ text }) => /\bparchment-(?:copper|bronze|slate)/.test(text));
    expect(readers.map(({ file }) => file)).toEqual([]);
  });
});
