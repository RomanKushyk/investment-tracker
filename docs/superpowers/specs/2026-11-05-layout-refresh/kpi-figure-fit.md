# A KPI figure wider than its tile (wave 31)

Brief #838, an amendment to waves 1 and 18. /overview's four «Показники» tiles set the value at the display row's tile size, 30 (22 below md), two across below `xl` and four from it. The value cannot wrap: the figure keeps its group spaces as no-break spaces, and the gain and the return are `whitespace-nowrap`. No signed line said what a tile does when its figure is wider than the tile. As shipped, a seven-digit figure runs past its tile at 360, 768 and 1280, and at 360 it pushes the page sideways. At 320, WCAG 1.4.10's reflow width, the seed's own capital gain and total return already run past their tiles. Two steps settled it, drawn on the live app over the shipped fake API and seed, with the «Показники» section restyled in place.

It overturns the tile line in [shell.md](shell.md#page) and the display row's tile size in [type.md](type.md#signed), each of which points here. The tile's anatomy (wave 1's H2) and the K2 figure (wave 18) hold whole.

## Renders

/overview's «Показники» at 1440, the seed's figures above the seven-digit ones, light over dark. Seven digits still fit at 30.

![/overview's tiles at 1440, the seed and seven digits, light over dark](renders/w31f1.jpeg)

The same at 768, light beside dark: the seven-digit figures step down to `kpi` 22 in two columns.

![/overview's tiles at 768, the seed and seven digits, light beside dark](renders/w31f2.jpeg)

At 360 and 320, light and dark. At 360 the seven-digit figures step down to `h3` 17 in two columns. At 320 the seed steps down to 17. The seven-digit figures do not fit two columns even at 17, so the tiles drop to one column, where the size is decided again from the top and comes back to 22.

![/overview's tiles at 360 and 320, the seed and seven digits, light and dark](renders/w31f3.jpeg)

In the tall frames, the glow ends below the first screen because a full-page capture does not repeat the fixed backdrop. Only the values were replaced, so the seven-digit total-return tile keeps the seed's green sub-line under its loss.

The round, the seed and the seven-digit figures as shipped beside A, B, B then A, C and D, in dark: [320](renders/w31s1-320.jpeg), [360](renders/w31s1-360.jpeg), [768](renders/w31s1-768.jpeg), [1280](renders/w31s1-1280.jpeg) and [1440](renders/w31s1-1440.jpeg). At 320 the round's «B then A» keeps 17 in one column. The final re-decides the size from the top, and comes back to 22; that is what was signed.

## Signed

- **The rule (step 1, B then A).** When any of the four tile values runs past its tile's content box, the four step down one role together:
  - at md and up: `display-tile` 30 → `kpi` 22 → `h3` 17;
  - below md: `kpi` 22 → `h3` 17.

  Each step takes the role's size and line height. K2 holds at every step: the figure at 600 −.01em, its unit at 70 % in `muted`. The four tiles always share one size.
- **The column fallback.** Where `h3` still overflows, the grid drops columns, 4 → 2 → 1, only as far as it must. At each column count the size is decided again from the top, so one column takes the largest role that fits.
- **When it is decided.** On the figures' final values, never mid-tween, so a count-up never flips the layout. It is decided again when the tiles' width changes (the window, or the rail collapsing or expanding), when the figures change, and once the fonts have loaded. The change is not animated.
- **The placeholder** keeps the shipped grid. It holds no figures to measure.
- **The scope (step 2).** /overview's four tiles only. «Отриманий дохід» on /overview and /payouts' «Отримано загалом» and «Реінвестовано» hold a seven-digit figure at every width, so they keep their size. /portfolio's cards show asset names, not figures.
  - *Overturned by wave 32: «Отриманий дохід» becomes one of /overview's four tiles, under this rule ([overview-hero.md](overview-hero.md#signed)).*
- **What holds.** Wave 1's tile anatomy (padding 16, the lines 8 apart, label over value over sub), K2, the two-across and four-across grids for figures that fit, the hero's capital, and the asset rows' figures.
  - *Overturned by wave 32 for the hero: its figure is now the net return, which keeps the hero's size ([overview-hero.md](overview-hero.md#signed)).*

## Rejected

- **A, fewer columns alone:** sizes stay 30 and 22, and the grid drops columns until the figures fit. The layout follows the data: one long figure turns the tiles into one column at 360 and 768 and into two rows at 1280, and at 320 the seed alone stacks them.
- **B, the role step alone:** it fails at 320, where the seven-digit figures run past their tiles even at 17.
- **C, compact notation** («+1,1 млн ₴», ICU's `uk` short form), with the full figure in `title` and the accessible name: the exact figure is lost on a tracker whose figures are its point. `title` shows neither on touch nor on keyboard focus, and the tile is not focusable, so the full figure is out of reach on a phone.
- **D, the ₴ under the digits:** it fails at every width but 1440, because the digits alone are wider than the tile.
- **A fluid size** (`clamp()` over `cqi`): not drawn. See below.

## Settled by research

- **Exact, not compact.** Molecula's metric guidance: "If small changes to a large value are relevant, show the full number." WCAG 1.4.4 accepts truncated text only "if the component's full content is available on focus or after user activation".
- **Roles, not a fluid size.** web.dev, *Baseline in action: fluid type*: "Using viewport or container-relative units on their own for `font-size` is always hostile to the user." WCAG lists F94 for viewport units that block text resize. type.md: every size maps to a role. B is the in-role form of a fluid size.
- **The narrowest width is 320.** WCAG 2.2 SC 1.4.10 asks for content without loss "at a width equivalent to 320 CSS pixels", which is a 1280 window at 400 %.
- **The widths checked.** Tailwind's `xl` is 80rem, so 1280 is the narrowest four-across window, and md is 768. Responsive testing checks each breakpoint and one pixel under it.

## Implementation checks

- #839:
  - The rule lives in `KpiCard`'s `tile` variant and its grid on /overview. Sizes are the role utilities (`text-display-tile`, `text-kpi`, `text-h3`), never a `text-[Npx]`, so the type census holds.
  - The browser check, in the chrome-devtools MCP with transitions off: «+1 119 398,27 ₴» in the capital-gain tile and «−1 119 398,27 ₴» in the total-return tile, and then the seed's figures. Each value stays inside its tile's content box, and the page does not scroll sideways, at 320, 360, 767, 768, 1279, 1280 and 1440, in light and dark. At 1280 it is checked with the rail expanded and collapsed. 320 and 360 are mobile emulation.
    - *Overturned by wave 32: the total-return tile leaves /overview, and «Отриманий дохід» takes its place among the four ([overview-hero.md](overview-hero.md#signed)).*
  - A unit test pins the decision: given the tile widths and the figures' widths, the role and the column count it returns. That includes 320, where the seed takes `h3` in two columns and the seven-digit figures take `kpi` in one.
