import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// #889, #892: a button disabled while its request (or the read it waits on) runs is `busy`, and
// `gated` only for a cause the user must resolve (button-variants.ts: "BUSY must not read like one
// you may never press"). A site that passes no tone reads as the default, `gated`.
const here = dirname(fileURLToPath(import.meta.url));

/** Each site's submits, found by their `disabled` expression: how many, and the tone each passes. */
const SITES: [file: string, disabled: string, tone: string, count: number][] = [
  [
    'screens/TransactionPanel.tsx',
    'recordTransaction.isPending || form.formState.isSubmitting',
    "'busy'",
    1,
  ],
  ['components/forms/AssetForm.tsx', 'pending', "'busy'", 1],
  // The bar's Save and the one below md.
  ['screens/DailyQuotes.tsx', 'saveSnapshot.isPending || dayPending', "'busy'", 2],
  ['screens/portfolio/AssetDialogs.tsx', 'deleteAsset.isPending', "'busy'", 1],
  [
    'screens/settings/DangerZone.tsx',
    '!armed || clearAll.isPending',
    "clearAll.isPending ? 'busy' : 'gated'",
    1,
  ],
  ['components/ui/EditActions.tsx', 'saveDisabled', "busy ? 'busy' : 'gated'", 1],
  // The outline and ghost ones. The backup is busy while it downloads, gated once it is done.
  [
    'screens/settings/DangerZone.tsx',
    'backup.pending || backedUp',
    "backup.pending ? 'busy' : 'gated'",
    1,
  ],
  [
    'screens/portfolio/AssetDialogs.tsx',
    'backup.pending || backedUp',
    "backup.pending ? 'busy' : 'gated'",
    1,
  ],
  ['screens/Settings.tsx', 'backup.pending', "'busy'", 1],
  // «Відновити приховані» with nothing to restore passes no tone: that is `gated`.
  ['screens/Settings.tsx', 'count === 0', "'gated'", 1],
  // The confirm (outline) and the skip (ghost).
  ['screens/daily-quotes/CouponDueCard.tsx', 'pending', "'busy'", 2],
  ['screens/settings/ImportRow.tsx', 'busy', "'busy'", 1],
  // The cancel (ghost) and the danger.
  ['screens/settings/ImportDialog.tsx', 'pending', "'busy'", 2],
  ['screens/TransactionPanel.tsx', 'deleteTransaction.isPending', "'busy'", 1],
  // The batch Cancel (ghost).
  ['components/ui/EditActions.tsx', 'busy', "'busy'", 1],
  ['screens/settings/CsvExportRow.tsx', 'building === table.key', "'busy'", 1],
];

const flat = (s: string) => s.replace(/\s+/g, ' ').replace(/"/g, "'").trim();

/** Every `<Button>`'s `disabled` and `disabledTone`, as written, from the file's syntax tree. */
function buttons(file: string): { disabled?: string; tone?: string }[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(join(here, file), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found: { disabled?: string; tone?: string }[] = [];
  const attr = (el: ts.JsxOpeningLikeElement, name: string) => {
    const a = el.attributes.properties.find(
      (p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText(source) === name,
    );
    const init = a?.initializer;
    if (!init) return undefined;
    if (ts.isStringLiteral(init)) return `'${init.text}'`;
    if (ts.isJsxExpression(init) && init.expression) return flat(init.expression.getText(source));
    return undefined;
  };
  const visit = (node: ts.Node) => {
    if (
      (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) &&
      node.tagName.getText(source) === 'Button'
    )
      // No tone is `gated`: `button-variants.ts`'s `defaultVariants.disabledTone`.
      found.push({
        disabled: attr(node, 'disabled'),
        tone: attr(node, 'disabledTone') ?? "'gated'",
      });
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe('a button pending its request reads busy', () => {
  it.each(SITES)('%s: disabled by %s takes %s', (file, disabled, tone, count) => {
    const hits = buttons(file).filter((b) => b.disabled === flat(disabled));
    expect(hits.length, `<Button disabled={${disabled}}> in ${file}`).toBe(count);
    for (const b of hits) expect(b.tone, file).toBe(flat(tone));
  });
});
