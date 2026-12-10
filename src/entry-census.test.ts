import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// One motion owns a screen's entry, the shell's (`motion.md` § Signed, A2), so a fade or a stagger
// nobody named on this allow-list fails here, wherever in the app it is written.
const here = dirname(fileURLToPath(import.meta.url));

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
/** Every module under `src/app`, `src/screens` and `src/components` but the tests. */
const FILES = ['app', 'screens', 'components'].flatMap((dir) =>
  readdirSync(join(here, dir), { recursive: true, encoding: 'utf8' })
    .map((f) => `${dir}/${f.replaceAll('\\', '/')}`)
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)),
);

const LINES = FILES.flatMap((file) =>
  stripTs(readFileSync(join(here, file), 'utf8'), file)
    .split('\n')
    .map((text, i) => ({ file, line: i + 1, text })),
);

/** A kept fade, stagger or delay: its file, a fragment of the line that carries it, and why. */
const KEPT: { file: string; fragment: string; why: string }[] = [
  // daily quotes
  { file: 'screens/DailyQuotes.tsx', fragment: 'gap-[5px] text-label font-semibold', why: 'chip' },
  { file: 'screens/DailyQuotes.tsx', fragment: 'fixed inset-x-0', why: 'the keyboard bar rises' },
  {
    file: 'screens/daily-quotes/QuoteRow.tsx',
    fragment: 'text-label font-semibold text-ink',
    why: 'chip',
  },
  {
    file: 'screens/daily-quotes/QuoteRow.tsx',
    fragment: "enter ? 'animate-in duration-300",
    why: 'actions',
  },
  { file: 'screens/daily-quotes/QuoteRow.tsx', fragment: 'text-small text-muted', why: 'status' },
  { file: 'screens/daily-quotes/QuoteRow.tsx', fragment: 'text-small text-warn', why: 'status' },
  {
    file: 'screens/daily-quotes/QuoteRow.tsx',
    fragment: 'text-small text-neg duration-300',
    why: 'status line',
  },
  { file: 'screens/daily-quotes/QuoteRow.tsx', fragment: 'text-small text-faint', why: 'status' },
  {
    file: 'screens/daily-quotes/QuoteRow.tsx',
    fragment: "'animate-in fade-in duration-300'",
    why: 'the ghost and its tag',
  },
  { file: 'screens/daily-quotes/QuoteRow.tsx', fragment: 'w-[52px]', why: 'chip' },
  {
    file: 'screens/daily-quotes/QuoteRow.tsx',
    fragment: 'text-right text-small text-neg',
    why: 'error',
  },
  { file: 'screens/daily-quotes/FetchQuotesButton.tsx', fragment: 'key={state}', why: 'label' },
  {
    file: 'screens/daily-quotes/FetchQuotesButton.tsx',
    fragment: 'animate-in text-small duration-220',
    why: 'line',
  },
  { file: 'screens/daily-quotes/CouponDueCard.tsx', fragment: 'mt-1 animate-in', why: 'error' },
  { file: 'screens/daily-quotes/CouponDueCard.tsx', fragment: 'mt-2.5 animate-in', why: 'reveal' },
  // the ledger
  { file: 'screens/TransactionPanel.tsx', fragment: 'slide-in-from-top-2', why: 'reveal' },
  { file: 'screens/TransactionPanel.tsx', fragment: 'text-small text-neg', why: 'error' },
  { file: 'screens/TransactionPanel.tsx', fragment: '${TBODY} animate-in', why: 'ledger record' },
  { file: 'screens/TransactionPanel.tsx', fragment: 'animate-in rounded-[9px]', why: 'ledger row' },
  // analytics
  { file: 'screens/Allocation.tsx', fragment: 'text-right text-small text-neg', why: 'error' },
  { file: 'screens/Allocation.tsx', fragment: 'inline-flex animate-in items-center', why: 'chip' },
  { file: 'screens/Portfolio.tsx', fragment: 'justify-end gap-2.5', why: 'row actions' },
  { file: 'screens/Portfolio.tsx', fragment: 'mb-3.5 animate-in', why: 'the edit toggle shows it' },
  // settings and profile
  { file: 'screens/Settings.tsx', fragment: 'text-right text-small text-neg', why: 'error' },
  { file: 'screens/Settings.tsx', fragment: 'key={count}', why: 'a count changes' },
  { file: 'screens/settings/DangerZone.tsx', fragment: 'key={String(backedUp)}', why: 'label' },
  {
    file: 'screens/settings/ImportRow.tsx',
    fragment: "'animate-in fade-in slide-in-from-top-1'",
    why: 'warning',
  },
  { file: 'screens/settings/ImportDialog.tsx', fragment: "'animate-in duration-200", why: 'step' },
  { file: 'screens/settings/ImportDialog.tsx', fragment: '@min-[420px]:contents', why: 'step' },
  { file: 'screens/settings/ImportDialog.tsx', fragment: '"animate-in duration-200', why: 'step' },
  { file: 'screens/settings/ImportDialog.tsx', fragment: 'rounded-2xl bg-panel', why: 'step' },
  // the signed-out steps: what lands after a step entered, never its entry
  {
    file: 'screens/sign-in/GoogleButton.tsx',
    fragment: 'flex animate-in flex-col duration-300',
    why: 'Google arriving late',
  },
  {
    file: 'screens/sign-in/SignIn.tsx',
    fragment: '<div className="animate-in duration-300',
    why: 'Google arriving late',
  },
  {
    file: 'screens/sign-in/SignIn.tsx',
    fragment: '<span className="animate-in',
    why: 'status line',
  },
  {
    file: 'screens/sign-in/SignIn.tsx',
    fragment: 'mt-3 animate-in duration-200',
    why: 'retry check',
  },
  { file: 'screens/sign-in/SignIn.tsx', fragment: 'mt-4 animate-in', why: 'retry link' },
  { file: 'screens/sign-in/parts.tsx', fragment: 'key={error}', why: 'error' },
  { file: 'screens/sign-in/parts.tsx', fragment: 'flex animate-in gap-1 text-neg', why: 'error' },
  { file: 'screens/sign-in/parts.tsx', fragment: 'mt-3 animate-in text-small', why: 'error' },
  { file: 'screens/sign-in/parts.tsx', fragment: 'flex animate-in items-start gap-2', why: 'note' },
  // the super-admin's
  { file: 'screens/AdminUsers.tsx', fragment: 'key={row.id}', why: 'row' },
  {
    file: 'screens/admin-users/ConfirmRuling.tsx',
    fragment: '[overflow-wrap:anywhere] text-neg',
    why: 'error',
  },
  {
    file: 'screens/archive/Repairs.tsx',
    fragment: 'mt-3 flex animate-in gap-2.5',
    why: 'notice',
  },
  { file: 'screens/archive/Repairs.tsx', fragment: 'mt-3 animate-in text-small', why: 'error' },
  { file: 'screens/archive/RunLog.tsx', fragment: 'align-top', why: 'run log row' },
  { file: 'screens/archive/RunLog.tsx', fragment: 'data-run', why: 'run log record' },
  { file: 'screens/archive/RunLog.tsx', fragment: 'h-[22px]', why: 'run log chip' },
  // components: overlays, fields, chips, lines and rows
  { file: 'components/ui/Dialog.tsx', fragment: 'bg-scrim', why: 'overlay' },
  { file: 'components/ui/Dialog.tsx', fragment: 'const PANEL_CLASS', why: 'dialog' },
  { file: 'components/ui/Dialog.tsx', fragment: 'const TOP_PANEL_CLASS', why: 'dialog' },
  { file: 'components/ui/DatePicker.tsx', fragment: 'w-[252px]', why: 'calendar view swap' },
  { file: 'components/ui/DatePicker.tsx', fragment: 'RadixDialog.Overlay', why: 'overlay' },
  { file: 'components/ui/DatePicker.tsx', fragment: 'rounded-2xl glass', why: 'popover' },
  { file: 'components/ui/Select.tsx', fragment: 'rounded-[14px] glass', why: 'popover' },
  {
    file: 'components/ui/PeriodControl.tsx',
    fragment: 'animate-in duration-220 fade-in',
    why: 'window line',
  },
  { file: 'components/forms/ColorField.tsx', fragment: 'rounded-[14px] glass', why: 'popover' },
  { file: 'components/ui/Tooltip.tsx', fragment: 'rounded-[8px]', why: 'tooltip' },
  {
    file: 'components/ui/Reveal.tsx',
    fragment: 'animate-in fade-in ${slide[0]}',
    why: 'reveal (#643)',
  },
  {
    file: 'components/ui/CashShortChip.tsx',
    fragment: 'inline-flex max-w-full animate-in',
    why: 'chip',
  },
  { file: 'components/ui/ParseSkips.tsx', fragment: '${className}', why: 'notice line' },
  { file: 'components/ui/ParseSkips.tsx', fragment: 'mt-1.5 flex', why: 'its list unfolds' },
  { file: 'components/ui/RecordCard.tsx', fragment: 'const enter', why: 'row (#642)' },
  { file: 'components/ui/ReminderStrip.tsx', fragment: 'const STAGGER', why: 'reminders (#96)' },
  { file: 'components/ui/ReminderStrip.tsx', fragment: 'slide-in-from-top-1', why: '#96' },
  { file: 'components/ui/ReminderStrip.tsx', fragment: 'self-start', why: 'reminders (#96)' },
  {
    file: 'components/forms/AssetForm.tsx',
    fragment: 'animate-in text-small text-neg',
    why: 'error',
  },
  {
    file: 'components/forms/AssetForm.tsx',
    fragment: 'text-right text-small text-neg',
    why: 'error',
  },
  {
    file: 'components/forms/AssetForm.tsx',
    fragment: "swapped ? 'animate-in duration-220",
    why: 'the ref control swap (#643)',
  },
  { file: 'components/charts/YieldLines.tsx', fragment: 'LEAD_FADE', why: 'a series lead' },
  {
    file: 'components/loading/Placeholder.tsx',
    fragment: 'className="animate-in',
    why: 'placeholders (#723)',
  },
  // the shell, its overlays and the boundaries' card (#688)
  { file: 'app/AppHeader.tsx', fragment: 'md:slide-in-from-top-1', why: 'the bar' },
  { file: 'app/AppHeader.tsx', fragment: 'flex min-w-0 animate-in', why: 'the bar swaps' },
  { file: 'app/Boundaries.tsx', fragment: 'max-w-[440px] animate-in', why: '#688' },
  { file: 'app/Dock.tsx', fragment: '${TAB} animate-in', why: 'dock tab' },
  { file: 'app/Sidebar.tsx', fragment: 'h-[18px] min-w-5', why: 'badge' },
  { file: 'app/Sidebar.tsx', fragment: 'flex-col gap-0.5', why: 'nav list' },
  { file: 'app/Sidebar.tsx', fragment: "shown ? 'animate-in", why: 'sheet panel' },
  { file: 'app/Sidebar.tsx', fragment: 'fill-mode-backwards', why: 'rail and panel cross-fade' },
  { file: 'app/Sidebar.tsx', fragment: 'inset-0 z-40 bg-scrim', why: 'overlay' },
  { file: 'app/SidebarRail.tsx', fragment: 'key={role}', why: 'role swap' },
  // delays a motion of its own keeps
  { file: 'screens/settings/ImportDialog.tsx', fragment: 'index * 40', why: 'dialog step' },
  { file: 'components/charts/AllocationBar.tsx', fragment: 'GROW_MS', why: 'chart growth' },
  { file: 'components/ui/RecordCard.tsx', fragment: '(index % 4) * 60', why: 'row (#642)' },
  { file: 'screens/daily-quotes/QuoteRow.tsx', fragment: 'fillDelay(index)', why: 'fetch fill' },
];

const MOTION = /\b(?:animate-in|STAGGER|animationDelay)\b/;

const kept = (file: string, text: string) =>
  KEPT.some((k) => k.file === file && text.includes(k.fragment));

describe("a screen's entry", () => {
  it('reads every screen and component', () => {
    expect(FILES).toContain('screens/Overview.tsx');
    expect(FILES).toContain('screens/daily-quotes/QuoteRow.tsx');
    expect(FILES).toContain('components/ui/Card.tsx');
    expect(FILES).toContain('components/ui/Dialog.tsx');
    expect(FILES).toContain('app/Layout.tsx');
  });

  it('is no card fading or staggering in on its own: every one left is on the list', () => {
    const loose = LINES.filter(({ file, text }) => MOTION.test(text) && !kept(file, text));
    expect(loose.map(({ file, line, text }) => `${file}:${line} ${text.trim()}`)).toEqual([]);
  });

  it('keeps no allow-list entry that matches nothing', () => {
    const stale = KEPT.filter(
      (k) =>
        !LINES.some(
          ({ file, text }) => file === k.file && MOTION.test(text) && text.includes(k.fragment),
        ),
    );
    expect(stale.map((k) => `${k.file} ${k.fragment}`)).toEqual([]);
  });
});
