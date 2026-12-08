import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { ratio, resolve, stripCss, themeBlocks } from '../__fixtures__/palette';

// A LEDGER ROW CAN BE DELETED, and the property worth pinning is not that it can — it is
// that the ✕ ASKS. A DELETE HERE IS NOT UNDOABLE: the row leaves the dataset and every derived
// figure recomputes from what is left, so one mis-click on a hover-revealed glyph is a
// silent loss of money data.
//
// So the ✕ may only ever change WHICH ROW IS ASKING; the mutation belongs to the confirm
// button alone, and this file fails if a later refactor wires the glyph straight to
// `mutate` — the shape a "simplification" would take.
//
// A source test: it reads the panel's source rather than mounting it and pressing anything, in
// the suite's `node` environment.
const here = dirname(fileURLToPath(import.meta.url));
const RAW = readFileSync(join(here, 'TransactionPanel.tsx'), 'utf8');

/** COMMENTS STRIPPED BEFORE MATCHING: the prose above names `mutate` and the confirm button,
 *  so an unstripped read lets a comment answer for the wiring.
 *
 *  Copied SIGNATURE AND ALL rather than imported — the house idiom is a guard that stands
 *  alone, and a copy that drifts in shape cannot be folded back if they are ever pooled. */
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
const CODE = stripTs(RAW, 'TransactionPanel.tsx');

describe('deleting a ledger row', () => {
  it('gives a confirmed coupon its occurrence back', () => {
    // The card's confirm writes the payout AND rolls `asset.nextCoupon` forward, and THE GRID
    // WALK NEVER LOOKS BEHIND THE POINTER — so deleting only the transaction took the
    // occurrence out of the ledger, the due cards, the reminders and income at once.
    expect(CODE).toMatch(/rollbackNextCoupon\(/);
    // In the delete's own request: a second write of the pointer could fail on its own, after the
    // row was gone and the success toast shown.
    expect(CODE).toMatch(
      /deleteTransaction\.mutate\(\s*\{\s*id: tx\.id,[\s\S]*?reopen: \{ assetId: asset\.id, nextCoupon: reopened \}/,
    );
    expect(CODE).not.toMatch(/updateAsset/);
    expect(
      CODE,
      'the deleted row can settle its own occurrence — the REMAINING ledger is what decides it',
    ).toMatch(/transactions\.filter\(\(t\) => t\.id !== tx\.id\)/);
    expect(CODE, 'the toast reports the ledger alone, not that the schedule moved').toMatch(
      /couponReopenedToast/,
    );
  });

  it('names the record in the question, and announces it', () => {
    // The asking state REPLACES the row, so its label, amount and date are gone at the moment
    // of confirming something unrecoverable.
    expect(CODE).toMatch(/role="alert"/);
    expect(CODE).toMatch(/delete\.ask\(f\.money\(tx\.amount\), f\.dateShort\(tx\.date\)\)/);
  });

  it('gives the labelled buttons the overlay, never the squared box', () => {
    // `TAP_44_BOX` squares a control below `md` and «Видалити» has no wrap opportunity inside
    // it, spilling out of its own border. The variants' base carries `TAP_44`.
    const asking = CODE.slice(CODE.indexOf('role="alert"'), CODE.indexOf('delete.cancel'));
    expect(asking).not.toContain('TAP_44_BOX');
    expect(asking, 'the keyboard leaves the question it just asked').toContain('autoFocus');
  });

  it('asks in ink beside a warn glyph, with the two answers on the button variants', () => {
    // The brief (controls-and-overlays.md § Settled by the brief): the question is not an
    // error, so it is `ink`, and the glyph carries the caution.
    const question = CODE.match(/<span\s+role="alert"\s+className="([^"]*)"/);
    expect(question, 'the question lost its alert').not.toBeNull();
    expect(question![1]).toContain('text-ink');
    expect(question![1]).not.toContain('text-neg');
    // From where the question is built, once for both widths: the glyph stands before it.
    const asking = CODE.slice(
      CODE.indexOf('const question ='),
      CODE.indexOf('</Button>', CODE.indexOf('delete.cancel')),
    );
    expect(asking).toMatch(/<TriangleAlert[^>]*className="[^"]*text-warn/);
    expect(asking).toMatch(/<Button\s+variant="outlineDanger"\s+size="xs"/);
    expect(asking).toMatch(/<Button\s+variant="ghost"\s+size="xs"/);
  });

  it('asks first — the ✕ only marks the row, it never deletes', () => {
    // The glyph's handler, isolated: it sets the asking id and nothing else.
    const glyph = CODE.match(/aria-label=\{t\.transaction\.delete\.aria\}[\s\S]*?\/>/);
    expect(glyph, 'the delete glyph is gone').not.toBeNull();
    expect(glyph![0]).toMatch(/onClick=\{\(\) => setConfirmingId\(tx\.id\)\}/);
    expect(glyph![0]).not.toMatch(/removeTransaction|\.mutate\(/);
  });

  it('deletes from the confirm button only, and there is exactly one caller', () => {
    expect(CODE).toMatch(/onClick=\{\(\) => removeTransaction\(tx\)\}/);
    // `removeTransaction` is the single path to the mutation, called from one place.
    expect((CODE.match(/removeTransaction\(/g) ?? []).length).toBe(2); // the definition + one call
    expect((CODE.match(/deleteTransaction\.mutate\(/g) ?? []).length).toBe(1);
  });

  it('keeps the asking row asking when the delete fails', () => {
    // `onSuccess` clears it; `onError` deliberately does not, so the answer is still one
    // press away instead of lost with the toast.
    const call = CODE.slice(CODE.indexOf('deleteTransaction.mutate('));
    const body = call.slice(0, call.indexOf('\n  }'));
    expect(body).toMatch(/onSuccess: \(\) => \{[\s\S]*?setConfirmingId\(undefined\)/);
    const onError = body.slice(body.indexOf('onError'));
    expect(onError).not.toMatch(/setConfirmingId/);
  });

  it('draws no row line: the records are told apart by the zebra', () => {
    // The four tables beside it draw none either (tables.md § Signed, wave 6), so a record is a
    // tinted shape and a rule between two records, or inside one, is a second way to say it.
    expect(CODE).not.toContain('border-hairline');
    expect(CODE).not.toContain('first:border-t-0');
    expect(CODE).not.toContain('divide-y');
  });

  it('shows a note under the line, and NOTHING when there is none', () => {
    // The ABSENT case is the normal one, so it must draw no empty line, no dash and no
    // placeholder. An `undefined` check rather than a truthiness one: `''` never reaches the
    // store, and a truthy test would hide a note typed as a single space if one ever did.
    expect(CODE).toMatch(/\{!asking && tx\.note !== undefined && \(/);
    expect(CODE).not.toMatch(/tx\.note \?\?/);
    expect(CODE).not.toMatch(/tx\.note \|\|/);
    // It wraps rather than truncating and holds no padding of its own for the ✕: from md the ✕'s
    // cell runs down beside it, below md the ✕ sits on the line above.
    //
    // ANCHORED ON THE ELEMENT THAT RENDERS `{tx.note}`, which is what makes the match
    // structural rather than positional: the withholding line above it opens with the very
    // same utilities, so a class-string pattern found the WITHHOLDING and then asserted the
    // note's wrapping about it.
    const note = CODE.match(/className="(mt-0\.5 text-small[^"]*)">\s*\{tx\.note\}/);
    expect(note).not.toBeNull();
    expect(note![1]).toContain('overflow-wrap:anywhere');
    expect(note![1]).not.toContain('truncate');
    expect(note![1]).not.toContain('pr-');
  });

  it('reveals the glyph on hover and leaves it visible on touch', () => {
    // A hover-only control does not exist on a phone, and always-on glyphs are noise on a
    // desktop. `focus-visible` keeps it reachable by keyboard, which hover alone never is.
    const glyph = CODE.match(/aria-label=\{t\.transaction\.delete\.aria\}[\s\S]*?\/>/)![0];
    for (const part of [
      'opacity-0',
      'group-hover/row:opacity-100',
      'focus-visible:opacity-100',
      'max-md:opacity-100',
    ]) {
      expect(glyph, `the glyph lost \`${part}\``).toContain(part);
    }
    // The hover group it belongs to is the record's own body, named: a bare `group` further up
    // would reveal every ✕ at once.
    expect(CODE).toMatch(/className=\{`\$\{TBODY\} animate-in/);
  });

  it('rests the ✕ on `muted`: its only cue, at 3 : 1 or more on `card` in both themes', () => {
    // The glyph is the button's only visible content, so WCAG 1.4.11 holds it to 3 : 1;
    // `faint` is decorative and stays under it on purpose (`field-border.test.ts`).
    const glyph = CODE.match(/aria-label=\{t\.transaction\.delete\.aria\}[\s\S]*?\/>/)![0];
    const classes = glyph.match(/className=\{`([^`]*)`\}/);
    expect(classes, 'the ✕ lost its template className').not.toBeNull();
    // Unprefixed only: `hover:text-neg` is the hover, not the rest.
    const rest = classes![1].split(/\s+/).filter((c) => c.startsWith('text-'));
    expect(rest, 'the ✕ rests on exactly one colour').toHaveLength(1);
    const blocks = themeBlocks(
      stripCss(readFileSync(join(here, '..', 'index.css'), 'utf8'), 'index.css'),
    );
    for (const theme of ['light', 'dark'] as const) {
      const r = ratio(
        resolve(blocks, theme, rest[0].slice('text-'.length)),
        resolve(blocks, theme, 'card'),
      );
      expect(r, `${theme} ✕ reads ${r.toFixed(2)} : 1 on \`card\``).toBeGreaterThanOrEqual(3);
    }
    expect(rest[0], 'the ✕ rests on the rank the row’s date reads').toBe('text-muted');
  });
});
