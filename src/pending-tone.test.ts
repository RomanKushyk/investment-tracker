import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// #889: a filled submit is `busy` while its request (or the read it waits on) runs, and `gated` only
// for a cause the user must resolve (button-variants.ts: "BUSY must not read like one you may never press").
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
      found.push({ disabled: attr(node, 'disabled'), tone: attr(node, 'disabledTone') });
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe('a submit pending its request reads busy', () => {
  it.each(SITES)('%s: disabled by %s takes %s', (file, disabled, tone, count) => {
    const hits = buttons(file).filter((b) => b.disabled === flat(disabled));
    expect(hits.length, `<Button disabled={${disabled}}> in ${file}`).toBe(count);
    for (const b of hits) expect(b.tone, file).toBe(flat(tone));
  });
});
