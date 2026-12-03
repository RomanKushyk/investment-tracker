import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { COLOR_KEYS } from '@quirenote/core/colors';

import {
  ASSET_SLOTS,
  channels,
  composite,
  declaredHex,
  declaredIn,
  glassPlanes,
  knobTintOf,
  mixOf,
  ratio,
  resolve,
  ruleBody,
  stripCss,
  themeBlocks,
} from './__fixtures__/palette';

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
// The second half is a MIGRATION GUARD AND ITS LIST IS CLOSED — a record of one migration,
// not a register to append to. The way a re-valuing goes wrong is not a missing name, which
// `floating-edges.test.ts` catches, but a value left behind in a declaration or in a
// sentence about one.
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
// and are therefore absent.
const RETIRED = [
  '#0f0f11',
  '#141416',
  '#1c1c1f',
  '#1c1c20',
  '#20272d',
  '#22301f',
  '#232327',
  '#26262a',
  '#2a2a2e',
  '#33261d',
  '#332714',
  '#333338',
  '#33333a',
  '#3a211b',
  '#3d3d42',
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
  '#d8b394',
  '#d9907e',
  '#dcbb80',
  '#dedcd8',
  '#e0bfa4',
  '#e3eadf',
  '#e4e8eb',
  '#e5a996',
  '#e8e7e4',
  '#e9e8e6',
  '#efe4e0',
  '#f0cec7',
  '#f0e6cb',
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
    // Two more recorded at their values.
    [
      "the switch's OFF edge on its own track, dark",
      'dark',
      'switch-border',
      'switch-track',
      2.046,
    ],
    // Three dark asset mains under 3 : 1 on `card`, under the relief rule: every place an asset
    // colour appears also names the asset (`palette.md` § Signed).
    ['energy on card — brown, dark', 'dark', 'energy', 'card', 2.836],
    ['ovdp6475 on card — plum, dark', 'dark', 'ovdp6475', 'card', 2.83],
    // Five places: at 2.775 the prose would round to 2.77, under the reading.
    ['c6 on card — crimson, dark', 'dark', 'c6', 'card', 2.77504],
  ];

  // The eight the sheet prints beside the tokens; the set is frozen rather than derived, so a
  // figure added to or removed from the stylesheet has to move this list with it.
  const STATED_IN_THE_SHEET = [
    'accent on panel, under 4.5 — its usage rule makes it every link in light',
    'warn from accent — a caution and the brand are one colour',
    'sb-label on the panel card — the version, light',
    'sb-label on the panel card — the version, dark',
    "the switch's OFF edge on its own track, dark",
    'energy on card — brown, dark',
    'ovdp6475 on card — plum, dark',
    'c6 on card — crimson, dark',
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
  // identifies — the plate on the sidebar's wall and on the signed-out page, the «q» on the plate.
  it.each([
    ['logo-outline', 'sb-bg', 'light'],
    ['logo-outline', 'sb-bg', 'dark'],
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

  // Wave 20's floor on the plane its gates were run on: in dark, three slots sit under it and
  // are recorded above; in light, none may.
  it.each(ASSET_SLOTS)('`%s` clears 3 : 1 on `card` in light', (slot) => {
    expect(
      ratio(resolve(BLOCKS, 'light', slot), resolve(BLOCKS, 'light', 'card')),
    ).toBeGreaterThanOrEqual(3);
  });

  // THE PLANES THE MARKS ARE PAINTED ON, 1.4.11's adjacent colour: a dot and the share bar on the
  // glass `Card` (its least plane, as `glass-surfaces.test.ts` reads text), /allocation's bars on
  // their `hairline` track, /attributes' bars on `bg-ink/8` over the glass. Each slot's least
  // reading across the three is recorded, under the relief rule.
  const AT_LEAST: [keyof typeof BLOCKS, string, number][] = [
    ['light', 'reit', 2.43],
    ['light', 'ovdp8976', 2.399],
    ['light', 'c5', 2.359],
    ['light', 'c7', 2.284],
    ['dark', 'energy', 1.892],
    ['dark', 'ovdp6475', 1.887],
    ['dark', 'c6', 1.851],
    ['dark', 'c8', 2.119],
  ];
  const least = (block: keyof typeof BLOCKS, slot: string) => {
    const glass = glassPlanes(CSS, block);
    const inkTrack = { ch: channels(resolve(BLOCKS, block, 'ink')), alpha: 0.08 };
    const planes = [
      ...glass,
      resolve(BLOCKS, block, 'hairline'),
      ...glass.map((plane) => composite(inkTrack, plane)),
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

// WAVE 20'S PALETTE (C3), `palette.md` § Signed: slot, then main, tint and tint-text per theme.
describe('the eight asset slots hold their signed values', () => {
  const C3: Record<(typeof ASSET_SLOTS)[number], { light: string[]; dark: string[] }> = {
    reit: { light: ['#ad811f', '#ece2ce', '#805c03'], dark: ['#b78a2c', '#392f1e', '#ca9c42'] },
    energy: { light: ['#973e28', '#e8d8cf', '#9b4630'], dark: ['#9f452f', '#34211e', '#e58870'] },
    ovdp8976: {
      light: ['#4f8dcc', '#dde4e9', '#2766a2'],
      dark: ['#5897d6', '#263140', '#6aaaea'],
    },
    ovdp6475: {
      light: ['#7f447b', '#e5d9dc', '#854a81'],
      dark: ['#874b82', '#2f222f', '#cc8bc5'],
    },
    c5: { light: ['#8b9026', '#e7e5cf', '#656902'], dark: ['#949932', '#32321f', '#a6ac4c'] },
    c6: { light: ['#9b334e', '#e9d6d5', '#9a4156'], dark: ['#a33a55', '#351f26', '#e48396'] },
    c7: { light: ['#049d9d', '#d1e7e2', '#036f6f'], dark: ['#0da7a7', '#173536', '#34baba'] },
    c8: { light: ['#1a7031', '#d4e0d1', '#206f33'], dark: ['#247738', '#1b2b20', '#6db979'] },
  };

  it.each(
    ASSET_SLOTS.flatMap((slot) =>
      (['light', 'dark'] as const).flatMap((block) =>
        ['', '-tint', '-tint-text'].map((part, i) => [slot + part, block, C3[slot][block][i]]),
      ),
    ),
  )('`%s` in %s is %s', (name, block, hex) => {
    expect(declaredHex(BLOCKS, block as keyof typeof BLOCKS, name)).toBe(hex);
  });

  // Only for the keys `SERIES` paints: Tailwind prunes an alias nothing reads
  // (`tailwind-sources.test.ts`), so a slot's aliases arrive with its `SERIES` entry.
  it('declares the `chart-` aliases of every slot `SERIES` paints', () => {
    for (const slot of COLOR_KEYS)
      for (const part of ['', '-tint', '-tint-text', '-label'])
        expect(CSS).toContain(`--color-chart-${slot}${part}: var(--color-${slot}${part});`);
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

// THE LOGO IS A PLATE AND A «q» (*Brand*), two tokens per theme, so the pill tokens are gone. Their
// hexes cannot join `RETIRED`: `reit` and `accent-pressed` still hold them.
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

  // `sb-bg` is the rail's and the drawer's wall, the plane their controls sit on with the BASE
  // rule's ring; the floating panel's is `card`. This is the half that keeps that true after a
  // re-valuing.
  it.each([
    ['page', 'light'],
    ['card', 'light'],
    ['panel', 'light'],
    ['sb-bg', 'light'],
    ['page', 'dark'],
    ['card', 'dark'],
    ['panel', 'dark'],
    ['sb-bg', 'dark'],
  ] as [string, keyof typeof BLOCKS][])('reads on `%s` in %s', (plane, block) => {
    expect(
      ratio(resolve(BLOCKS, block, 'focus'), resolve(BLOCKS, block, plane)),
    ).toBeGreaterThanOrEqual(3);
  });

  // #114: the sidebar's segments sit 2 apart, inside the ring's 4 px reach, so a ring can land on
  // its neighbour. The `card` halo fills the offset, so the ring's inner edge always reads on
  // `card`. Its outer edge reads on the well, the neighbour's knob, or, beside an end segment
  // whose padding is 3, 1 px of the ground: the floating panel's `card` fallback or the drawer's
  // `sb-bg`; never on an accent fill.
  it.each(
    (['light', 'dark'] as const).flatMap((block) =>
      (['card', 'sb-bg'] as const).map((ground) => [block, ground] as const),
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

// A payout type is not an asset: its families are literals at the asset values they replaced
// (`palette.md`, «Decoupled, values kept»), so re-valuing `reit` or `ovdp8976` moves no payout.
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
    expect(declaredHex(BLOCKS, block, name)).toBe(hex);
  });

  it('declares the `chart-` aliases the payout bars fill from', () => {
    expect(CSS).toContain('--color-chart-payout-dividend: var(--color-payout-dividend);');
    expect(CSS).toContain('--color-chart-payout-coupon: var(--color-payout-coupon);');
  });
});
