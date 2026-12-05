# Typography and numbers (wave 18)

Today the app has 18 arbitrary sizes from 9 to 26 px, 25 line heights, and no scale or floor written down; uppercase labels at four sizes and three trackings; the capital at 600 in the sidebar but 700 in the 360 header; and `font-mono` falling back to the system monospace, because no `--font-mono` is defined. This wave sets the role of each face, a scale with a floor, the small labels, and the KPI figure.

Every size maps to a role, so it overturns the earlier waves' sizes and line heights that fall outside the role table: everything under 11 px, 11.5, 12.5, 14 and 16 px, 12 / 18, and the ₴ of wave 1's tiles (15 / 500). Those lines point here. Two signed sizes fit no role; they are left open below.

## Renders

Every pick together (R2, S3, L3, K2) with wave 17's controls and wave 15's light glass: /overview and Settings at 1440 and 360; /balances, /transactions and the delete dialog at 1440; light and dark. The smallest text is 11 px on every screen, no text box overflows, and nothing scrolls sideways.

![Typography on /overview, Settings, /balances, /transactions and the dialog](renders/w18f.jpeg)

## Signed

- **The role table.** Each role is one size and line height; every size in use today maps to one of them.

  | Role | Size / line | Face | Weight, tracking, case | Today's sizes it absorbs |
  | --- | --- | --- | --- | --- |
  | label | 11 / 14 | Manrope | 500 caps +.12em (section titles, sidebar groups, column heads); 600 +.04em sentence case (labels over a figure) | 9, 9.5, 10, 10.5 |
  | small | 12 / 16 | Manrope (prose) · mono (figures) | 400; chart ticks and chips are 11 (label size) | 11, 11.5, 12, `text-xs` |
  | body | 13 / 18 | Manrope (prose, nav, buttons) · mono (fields, figures in rows) | 400 / 600; active nav 700 | 13, 13.5, 14, `text-sm` |
  | table | 13 / 18 | JetBrains Mono | cells 400, dates 600, totals 700 (held) | 12.5 |
  | sub | 15 / 20 | Manrope | 600 | 15, 16, `text-base` (not fields) |
  | h3 | 17 / 22 | Manrope | 600 | 17, 18, `text-lg` |
  | kpi | 22 / 26 | Manrope | 600 −.01em, K2 | 19, 22 |
  | title | 26 / 32 | Manrope | 600 | 26 |
  | display (wave 1, held) | capital 46 (360: 32) · tiles 30 (360: 22) · income 24 | Manrope | 600 −.01em, K2 | the signed canvas |

- *Wave 25 adds to the table: the display row gains hero 36 and header capital 18, the collapsed header's capital ([open-values-charts-type.md](open-values-charts-type.md#signed)).*
- *Overturned by wave 32: the display row's capital size now sets /overview's hero figure, the net return, and its «Отриманий дохід» size leaves /overview, whose income becomes a tile at the tile size ([overview-hero.md](overview-hero.md#signed)).*
- *Overturned by wave 31: the tiles' 30 (360: 22) is where they start. A value that will not fit steps the four down to `kpi` 22, then `h3` 17, together ([kpi-figure-fit.md](kpi-figure-fit.md#signed)).*
- *Amended by the owner's ruling on Google's button: its 14 / 20 is not folded into body, and stays off the table ([below](#googles-button)).*
- **Faces (R2).**
  - Manrope, with `tnum` from `body`'s `tabular-nums`, for headings, prose, subtitles, labels, nav, buttons, footnotes, dialog text, KPI and display figures.
  - JetBrains Mono for data: tables, figures inside rows (amounts, percentages, row dates), fields, chart ticks and IDs.
  - `--font-mono` becomes JetBrains Mono, so the uses of `font-mono` stop falling back to the system monospace.
- **Floor: 11 px** (Apple's iOS minimum; M3 Label S). Nothing renders smaller.
  - Fields stay 16 below md, the iOS zoom fix.
  - *Google's button is the one other size off the table ([below](#googles-button)).*
  - The 360 dock's «Дохідність» truncates at 11 px. The implementation must fit it, for example with −.01em on the dock label or a wider tab. No new size.
- **Line heights** are the role's own px values above, never a fixed box height, so WCAG 1.4.12's overrides (1.5 line, 0.12 letter, 0.16 word) only grow the box.
- **Labels (L3).**
  - Uppercase +.12em, 500 for section titles, sidebar groups and column heads.
  - Sentence case +.04em, 600 for a label that names a figure (KPI labels, the capital's label).
    - *Amended by wave 32: /overview's hero label now names the net return; the capital's label moves with the capital to the card beside it ([overview-hero.md](overview-hero.md#signed)).*
  - The other trackings (.08, .06, .02 em) retire.
- **The KPI figure (K2).**
  - The integer and decimals at the role size, Manrope 600, −.01em, the sign colour held.
  - The ₴ at 70 %, `muted`, 500, .18em from the digits.
  - It applies to every `kpi` and `display` figure: the capital in the card and the 360 card, the KPI tiles, «Отриманий дохід». The sidebar's one-line capital is body text and keeps one string.
    - *Amended by wave 32: on /overview the hero's display figure is the net return, the card beside it carries the day's change as a tile figure, and the capital moves to that card's foot as text ([overview-hero.md](overview-hero.md#signed)).*
  - The capital's weight is one: 600.
  - `money.ts` keeps its grammar and gains a way to hand back the unit apart (a parts formatter or a wrapper); tables keep one string.
- **Colours** are unchanged. Muted text at 11–13 px still needs AA, which the tokens give.
- **Records superseded.**
  - `docs/DECISIONS.md` *Language, numbers, fonts*: "JetBrains Mono for body and tables" becomes "for data"; the paragraph gains the role table and the floor.
  - `muted-legibility`: muted renders 11–13 px, no longer 9.5–13.
  - `screen-density`: the 10 px eyebrow becomes 11.
  - `data-portability`: "13px Space Grotesk", a stale face.
- **New copy.** None.

## Rejected

- **R1, today's split** (JetBrains Mono for body, subtitles, labels, nav, tables, fields and chart ticks): long prose reads as code, and no system the research checked sets UI text in mono.
- **R3, Manrope everywhere, mono only for table cells and IDs:** mono nearly disappears, and the app loses its most recognisable trait.
- **S1, today's sizes consolidated** (floor 10, keeping 12.5): a half-pixel size stays, and the floor is below Apple's iOS minimum.
- **S2, desktop-dense on Fluent / M3 steps** (body 14, floor 11): everything grows about 1 px, and dense screens lose rows.
- **L1, every small label uppercase:** fifteen uppercase labels on one screen; GOV.UK warns that block capitals are hard to read.
- **L2, every small label in sentence case:** section titles lose their mark.
- **K1, one string** (the ₴ at full size): at 46 px the ₴ competes with the digits, and wave 1's smaller tile ₴ is undone.
- **K3, K2 plus the decimals at 70 %:** the decimals read as less true, and the visible precision varies by size.

## Settled by research

- **Tabular figures in a proportional face.** Apple (`monospacedDigit()`), Polaris (`numeric`) and GOV.UK (table cells) set figures as tabular in a proportional face. None recommends a monospace face for UI numbers.
- **Product type scales use 8–11 sizes.** S3 follows Apple's macOS styles (body 13, footnote / caption 10–11, title 2 17, title 1 22, large title 26).
- **The label's case.** M2's overline is uppercase and "used sparingly", for introducing a section; M3 dropped it for Label S (11 / 16, no case transform); GOV.UK keeps capitals to short text.

## Settled with the brief

- The two faces, both covering Є І Ї Ґ and ₴.
- `font-mono` fixed to JetBrains Mono.
- `tabular-nums` on `body`.
- Line heights as a ratio per role, surviving WCAG 1.4.12's overrides.
- The number grammar, held.

## Google's button

The owner ruled that Google's button keeps Google Sans Medium at 14 / 20, off the role table. The census names it, with its count, beside the fields' 16.

- **The standard.** Google's Sign in with Google branding guidelines (developers.google.com/identity/branding-guidelines) give "The button font is Google Sans Medium" and, for the light, dark and neutral themes, "Google Sans Medium | 14/20". An app "must follow these guidelines to complete the app verification process". They permit scaling the whole button with its aspect ratio kept, and say nothing of a size set apart from it.
- **What ships.** Google's own button stylesheet sets `font-size: .875rem` (14 px) and no line height, so the 20 is the guideline's. FirebaseUI (`text-sm`, 14 / 20), Auth0 Lock (`font-size 14px`) and Supabase Auth UI (`baseButtonSize: '14px'` beside a `baseBodySize` of 13 px) keep it at 14 beside a smaller body.
- **The contrast.** Apple's Human Interface Guidelines let the host change the title font and size of Sign in with Apple; Google's give no such permission.
- **So** the button stays 14 / 20 beside the 13 / 18 body, and the «або» rule above it is `label`.

## Left open

Two sizes signed before this wave fit no role in the table, and are not in the display row (wave 1's canvas). No wave decides them, so the census test below cannot pass until they are mapped or named as display sizes:

- Manrope 36 / 600: the «Атрибути» hero figure (wave 7, [attributes-item.md](attributes-item.md#signed)) and the archive's empty-days figure (wave 10, [super-admin.md](super-admin.md#signed)).
  - *Answered by wave 25: hero 36 joins the display row ([open-values-charts-type.md](open-values-charts-type.md#signed)).*
- Manrope 20 / 600: the first-look card's title (wave 12, [empty-loading-error.md](empty-loading-error.md#signed)).
  - *Answered by wave 25: the title maps to h3, 17 / 22 ([open-values-charts-type.md](open-values-charts-type.md#signed)).*

## Implementation checks

- `ui-face.test.ts` holds `tabular-nums` and gains the face split.
- A new census test: no `text-[Npx]`, `leading-[…]` or tracking outside the role table, and no text below 11.
- A KPI test: the ₴ is its own span.
- Manrope's space, which the NBSP group separator also uses, is much narrower than JetBrains Mono's full cell, so «149 016 ₴» groups read tighter in Manrope. The KPI figures already show this today.

## Перенесено

Rules of the app's words that no code, test or decision records.

- **A button that performs an action is labelled with an imperative infinitive:** «Зберегти зріз», «Записати транзакцію».
- **No exclamation mark on screen.**
- **A danger button that opens a dialog, rather than acting, ends with U+2026 (…) in both languages,** and the ellipsis means exactly that.
- **Loading copy is an action under way, ending with U+2026:** «Отримання…», «Fetching…».
- **One word per term:** «котирування» for a quote, «дохідність» for yield.
