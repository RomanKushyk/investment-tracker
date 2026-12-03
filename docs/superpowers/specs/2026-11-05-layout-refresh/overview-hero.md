# The /overview hero leads with the net return (wave 32)

Brief #840; it amends waves 1, 3, 18, 23, 26 and 31, and epic #851 builds it. As built, the hero printed the total capital, its change was the capital gain, and its area plotted the served `balances.chart` totals from the window's first snapshot. A deposit inside the window lifted the area by its full amount, most of its height on the drawn top-up, while the change moved only by the day's prices.

The session began on that question: what the area plots, and from which day. It ended on a larger answer. The owner wants two things in the first seconds after opening the app:

- the net return («Загальна дохідність (чиста)»);
- what changed since yesterday.

The page's pictures answer what the figures cannot: is the return growing, and was there a sharp move, especially a fall. So the hero, the card beside it, the «Показники» tiles and the «Виплати» column were redrawn together, each keeping only what nothing else on the page says.

It overturns these lines, each of which points here:

- the hero in [shell.md](shell.md#page);
- the XIRR's place and the area's start ([Signed](open-values-shell-controls.md#signed)), the rejected hero with the XIRR inside it ([Rejected](open-values-shell-controls.md#rejected)), and #732's and #720's notes ([Implementation checks](open-values-shell-controls.md#implementation-checks)) in open-values-shell-controls.md;
- the hero's rate line in [loading-and-compositions.md](loading-and-compositions.md#signed), and the no-comparison rule's net-return card, now the hero ([Перенесено](loading-and-compositions.md#перенесено));
- the display row's capital and «Отриманий дохід» sizes, L3's example label and K2's list of figures in [type.md](type.md#signed);
- wave 31's scope, which left «Отриманий дохід» out, its list of what holds, which named the hero's capital, and #839's check, which named the total-return tile, in [kpi-figure-fit.md](kpi-figure-fit.md#signed): «Отриманий дохід» is now one of the four tiles, under the fit rule;
- the capital area's cropped domain in [charts.md](charts.md#signed): the hero no longer draws the capital, and /balances keeps that area.

## Renders

/overview at «1 місяць» (27.06–27.07.2026) on the shipped fake API and seed, plus a composed top-up on 15.07: a 3 942 ₴ deposit and a same-day buy of 4 ОВДП …6475, the seed's own `d3` + `b4` shape. The new pieces are composed in the live page with the app's CSS, and their series come from the core's own functions over the same rows the fake API serves. None of these series is served yet.

The page at 1440, dark and light:

![/overview at 1440, dark](renders/w32f-1440-dark.jpeg)

![/overview at 1440, light](renders/w32f-1440-light.jpeg)

The page at 360, dark and light, with the dock hidden for the capture:

![/overview at 360, dark](renders/w32f-360-dark.jpeg)

![/overview at 360, light](renders/w32f-360-light.jpeg)

In the 1440 frames the glow ends below the first screen, because a full-page capture does not repeat the fixed backdrop.

The rounds, each frame its variants top to bottom:

1. What the area plots, A, D, D+B, D+C1 and D+C2: [1440 dark](renders/w32s1-1440-dark.jpeg), [1440 light](renders/w32s1-1440-light.jpeg), [360 dark](renders/w32s1-360-dark.jpeg), [360 light](renders/w32s1-360-light.jpeg).
2. The net return with its income layer, F1, F2 and F3, each also with a composed 4 % fall in the REIT's price from 20.07: [1440 dark](renders/w32s2-1440-dark.jpeg), [1440 light](renders/w32s2-1440-light.jpeg), [360 dark](renders/w32s2-360-dark.jpeg).
3. F1's line strengths, L1 to L5: [360 dark](renders/w32s3-360-dark.jpeg), [360 light](renders/w32s3-360-light.jpeg).
4. Both layers filled with flat washes, C1 to C4: [360 dark](renders/w32s4-360-dark.jpeg), [360 light](renders/w32s4-360-light.jpeg).
5. Both layers filled with single-hue gradients, G1 to G4: [360 dark](renders/w32s5-360-dark.jpeg), [360 light](renders/w32s5-360-light.jpeg).
6. /yield's hues with /balances' line-and-gradient recipe, Y1 to Y3: [360 dark](renders/w32s6-360-dark.jpeg), [360 light](renders/w32s6-360-light.jpeg).
7. Less text on the hero, T1, T2 and T3: [1440 dark](renders/w32s7-1440-dark.jpeg), [360 dark](renders/w32s7-360-dark.jpeg).
8. The card beside the hero, Z1, Z2 and Z3: [1440 dark](renders/w32s8-1440-dark.jpeg), [360 dark](renders/w32s8-360-dark.jpeg).

## Signed

- **The hero's figure (step 7, T3).** The label is «Загальна дохідність (чиста)». The figure is the period's net return, the figure the «Загальна дохідність (чиста)» tile carried, in the hero's display role.
  - **Paint.** It takes `pos` or `neg` by its sign, as that tile painted it.
  - **On its row.** Beside it, in the body role, sit its % on net deposits in bold `pos` / `neg`, then the portfolio's money-weighted annual rate in `muted`, moved here from the tile with today's copy and mark: «· XIRR портфеля {rate}», or «· XIRR портфеля {rate} (річн.)» where the window spans under a year and the rate is extrapolated (`xirrIsExtrapolatedIn`, `packages/core/src/view/yield.ts`, the rule *Metric families and windows* gives the per-asset XIRR). The round drew the rate as «{rate} річних» on a month's window, without the mark. That is corrected here, because a month's rate extrapolated to a year must not read as a year's.
  - **What it drops.** The hero carries no «від DD.MM.YYYY», since the period's dates already stand under the period select. It carries no «на чисті поповнення», no capital, no $ and no rate line.
- **The hero's chart (steps 2 and 6, F1 and Y1).** The chart has two layers. It starts on the eve, the day before the window opens, which is the day the change is valued from. It ends on the window's last day.
  - **The net return.** At each day it is the total less the eve's total, less the net deposits since the eve. It is 0 on the eve, and its last point is the printed figure.
  - **The income after tax** since the eve: dividends and coupons less tax withheld. It is 0 on the eve, and it only rises.
  - **The identity.** Net return = capital gain + income after tax, at every point. So the gap between the two layers is the capital gain, the price move. It was checked to the kopeck at every point of every frame, and at «1 місяць», «3 місяці» and «Від початку».
  - **A deposit or a buy** moves neither layer.
  - **A fall** shows as the return's line dropping toward or under the income's line, or under 0.
  - **Each layer** is a 2 px line in its hue and, under it, a gradient of the same hue from 32 % at the top to 0: /balances' width and gradient (`BalancesArea`), drawn with straight segments rather than its curve.
  - **The hues.** The return is in `chart-accent`. The income is in `chart-income`, an alias in `@theme` of a new palette token, `income`: `#4a6178` in light and `#93a4b5` in dark. Those are today's slate, the values `payout-coupon` carries, in a token of their own so that neither repaints the other.
    - Until #735 repaints the assets, the same values are ОВДП …8976's on the «Активи» rows below. The owner accepted that double meaning when picking Y1 on step 6, where it was raised; the legend names the hero's layers.
  - **Drawing order.** The return's fill, the income's fill, the income's line, then the return's line on top.
  - **Interpolation.** Points sit by date on a hidden number axis, with straight segments between them.
  - **The range** is the two layers' own, always including 0. The 0 line is 1 px `field-border`.
  - **Size.** It stays 110 tall across the card, axis-less and `aria-hidden`.
- **The legend (step 6).** It sits under the chart, inside the card: «Дохідність» and «Дохід», each with a 12 × 2 key in its hue, in the small role and `muted`. Two series always carry a legend, so identity is never colour alone.
- **The card beside the hero (step 8, Z3).**
  - **Placement.** At md and up the hero and this card share a row, 1.6fr | 1fr with gap 14, the columns «Активи» | «Виплати» use. Below md the card stacks under the hero. The «Активи» | «Виплати» row keeps its own stacking point, below lg.
  - **Anatomy.** It takes the «Показники» tile's anatomy and the hero's card padding. It has no title.
  - **«За день».** The label reads «За день». When the quote day before the last is not the calendar day before it, the label reads «За день, з DD.MM». The figure is the change in the net return between those two quote days, in the tile role with K2's ₴, `pos` / `neg`. Under it sits that change's % of the earlier day's capital, small and semibold, `pos` / `neg`.
  - **The bars.** They show the change in the net return on each of the window's last 14 quote days.
    - Drawn in `accent` at 85 % from a 1 px `field-border` 0 line, with r2 corners, bars up to 24 wide, the band 64 tall.
    - The range always includes 0, so a fall is a bar under the line.
    - The bars count income: a payout day is a bar up.
  - **The foot.** One small line: «Капітал {capital} ₴ · {usd} $ · НБУ {rate} на {date}», with «НБУ» its link, as wave 23's H3 line read.
    - The round's Z3 frame drew it without the rate. That is corrected here, because wave 26 rejected the dollar figure alone ([open-values-shell-controls.md](open-values-shell-controls.md#rejected)).
- **«Показники» (step 9).** Four tiles: «Приріст капіталу» · «Отриманий дохід» · «Поповнено / Реінвестовано» · «Вільні кошти».
  - The first two add up to the hero's figure in every window with a baseline. In a window without one, the hero and «Приріст капіталу» read «немає з чим порівняти в цьому періоді» (the no-comparison rule, [loading-and-compositions.md](loading-and-compositions.md#перенесено)), while «Отриманий дохід» still counts the window's payouts.
  - «Отриманий дохід» shows the income after tax, with «дивіденди {d} ₴ · купони {c} ₴» as its sub, in `muted`.
  - The net-return tile leaves, because the hero carries it.
  - The other three tiles hold as built, the cash-short chip included. Wave 31's fit rule holds for the four.
- **«Виплати» (step 9).** «Найближчі виплати» and «Підказка ребалансу». The «Отриманий дохід» card leaves for the tiles.
- **«Активи».** Unchanged. Whether its lines should plot value is #850.

## Rejected

- **Step 1, one series for the capital area.** All five were overtaken by the owner's direction: the hero leads with the net return.
  - A, as built: the deposit's step, which no figure explains.
  - D, the total from the eve: it fixes the start but keeps the step.
  - D+B, the total with net deposits: the gap is the total-return tile's quantity, not the printed change.
  - D+C1 and D+C2, a single gain series.
- **Two charts, one for the capital gain and one for the net return.** Net return = capital gain + income, so they mostly repeat each other. One chart in two layers shows both.
- **F2, three fills** (income band, gain, loss in `neg`): three fills in 110 px, and the loss band mixes with the income band.
- **F3, the gap filled by its sign** in `pos` / `neg`. Green and red fills stand out from the style.
- **L1–L5, F1 with the income as a line only.** The owner's contrast was about fills: both layers carry one.
- **C1–C4, flat washes.** C1 and C2 are one copper in two strengths, C3 adds a hatch where prices took from income, and C4 has a neutral income. They read too contrasting.
- **G1–G4, single-hue or neutral gradients without lines.** Overtaken by the /yield hues with /balances' recipe.
- **Y2, a tan return over a slate income.** The widest pair by the validator, but the return leaves the copper of every capital chart.
- **Y3, a copper return over a tan income.** All warm, and the two lines sit close in light.
- **T1, the head shortened to two lines with the capital moved into a tile.** It worked as well as T3. T3 was taken because it gives the day its own card.
- **T2, the day's change as a second figure on the hero's right.** At 360 it wraps under the figure, and the head grows taller than T1's.
- **Z1, two halves in one card, and Z2, two stacked tiles.** Calm, but neither says what Z3's bars say: whether a single day jumped or fell.

## Settled by research

Each quote was found in a saved copy of its page.

- **The chart starts on the change's base day.**
  - Ghostfolio's `calculation-helper.ts` sets a month's start to `subDays(startOfMonth(new Date()), 1)`.
  - Its `portfolio-calculator.ts` takes "the values at the start date from the first day of the date range" and subtracts them from every point.
  - Portfolio Performance: "The market value at the beginning (MVB) of this period reflects the portfolio's status at the end of" its first day.
  - SEC Form N-1A Item 27A(d)(2): the line graph's initial investment is made "on the business day before the first day of the first fiscal year".
- **External flows are not performance.**
  - GIPS Handbook 1.A.35: "external cash flows are generally client driven and investment managers should not be rewarded or penalized for investment decisions outside of their control".
  - PostFinance (460.406): the TWR "eliminates the distorting effect of inpayments and outpayments".
- **Two layers, return over income.**
  - Portfolio Performance: "By default, two data series are displayed: Net Deposits (primarily deposits) and Total".
  - Sharesight's «Growth – Stacked» "layering capital gains, income, and currency movements".
  - Robinhood's balance chart says of itself that it "doesn't reflect investment returns".
- **History gives a figure its meaning.** Few: "no context is more useful than history".
- **Colour, measured with the dataviz validator** against `accent`, on its normal-vision floor:
  - Of the palette's hues, only `ink` clears the floor in both themes. Copper and slate sit under it, so the layers carry two more cues: a line each and the legend.
  - Flat washes of any two hues converge over the card. A fall's uncovered income read as gain, which ruled out flat fills.
  - On `card`, `faint` fails WCAG 1.4.11's 3 : 1 in light, so no layer is drawn in it.
  - The readings themselves are on review page part 5, wave 32, steps 3, 4 and 6.

## Settled for the builder

A builder's read of this section asked four questions. Each is settled by a recorded rule or decided here.

- **Ledger rows dated after the last quote day.** *Metric families and windows* already rules the close: it "counts units to the ledger's last row, where their flows end too", while quotes stop at the window's end. So the net return, the income and the tiles count cash and flows to the ledger's last row, and holdings at their last quotes. The chart's last point sits on the window's last quote day, valued by that close, so it equals the printed figure.
  - A deposit recorded today before today's quotes moves neither layer.
  - A payout recorded today lands in the hero and in «Отриманий дохід» together.
  - Today `totalReturnKpiIn` takes its cash at `w.to` but its deposits with no upper bound. That mismatch is fixed with the served series.
- **The ₴/$ toggle.** *Language, numbers, fonts* rules that the toggle "converts the DISPLAY of headline KPIs and the sidebar capital only". The hero's figure, «За день» and the foot's capital follow it as today's hero does: in $ mode they read in $, and the foot names the other currency after it. The bars and the chart carry no figures, so they do not change.
- **A quote day** is any snapshot, complete or not, the same days the printed figures are valued on. So at 09:30, «За день» and the last bar carry the moves quoted so far, and a later quote lands in that day's bar.
- **«Отриманий дохід»'s split** is after tax, so «дивіденди {d} ₴ · купони {c} ₴» adds up to the tile's figure. Today's card splits gross under a net total. The tile, now one of the hero's two parts, sums instead.

## Implementation checks

- **The series are the server's.** A selector computes nothing but the cut (`src/hooks/slices.ts`), so `GET /view` serves both layers per chart day from the eve, and the window's last 14 daily changes. A test pins the identity at every point: net return = capital gain (`netResultIn` with the ledger cut to that day) + income after tax.
- **Deposits.**
  - A deposit or a buy inside the window moves neither layer: a test with the top-up above.
  - The chart's first point is the eve at 0.
  - Its last point equals the printed figure.
- **Thin windows**, by `hasBaseline`'s two cases (`packages/core/src/view/overview.ts`), where any ledger row on or before the eve counts as held:
  - A window with no ledger row on or before its eve («Від початку», which opens on the portfolio's start) starts on its eve at 0 like every other window: nothing held is worth 0 there, so its first valued day already shows the first quote's move.
  - A window with a row on or before its eve that no snapshot valued has no baseline. The hero reads «немає з чим порівняти в цьому періоді», as the net-return card did, and no chart is drawn. Beside it, «За день» reads «—» with no bars, and the foot reads as in any window, since the capital does not depend on it.
  - A window with fewer than two points draws no chart, and fewer than two quote days draws no bars.
- **«За день».** «, з DD.MM» shows only when the day before the last quote day held no quotes.
- **`income` and `chart-income`.** The palette token `income` joins both themes' palette blocks, and the alias `chart-income` joins `@theme`'s chart aliases (`src/index.css`). `src/palette-mirror.test.ts` asserts the alias, and `src/tailwind-sources.test.ts` keeps it through the build.
- **Placeholders.** The hero's placeholder and Z3's placeholder follow wave 23's L2. The hero's loses the rate line's bar, and Z3's carries the figure, the bar band and the foot.
- **Fit.** At 1440, 768 and 360 in both themes nothing scrolls sideways, and Z3's foot wraps rather than overflows at 360. The four tiles keep wave 31's fit rule.
- **Accessible text.** The hero and Z3's figures read as text. The chart and the bars stay `aria-hidden`, and the legend is text.
- **Records.** When this is built:
  - `navigation-map.md`'s /overview rows (the hero, the tiles, «Виплати») are rewritten;
  - *Language, numbers, fonts* loses the 24/32 income role, and its /overview capital 46/52 (32/40 below md) becomes the hero's net return;
  - *Measurement* names the hero's net return as the figures mark;
  - *Interaction rules* names the hero's two hues.
