# The «Атрибути» item draws its yield chart where the bar was (wave 35)

Each /attributes item showed wave 7's progress bar between its hero and its facts. The owner asked for the asset's yield chart there instead, built from today's «Окремо» panel (brief #818). «Окремо» stays on /yield, where #786 redesigns it on its own scope, so the item takes the panel as it was when this wave was drawn. The bar's facts move: a bond's maturity becomes a fact and the chart's own line runs on toward it, and a fund's expected return becomes a fact and a dashed reference.

It overturns these lines, and each points here:

- in [attributes-item.md](attributes-item.md#signed), the progress bar (V1) with its contrast line, the fund hero's caption, the facts (F1), and the loading placeholder; and it amends F1's rule that a fact is not repeated; in its *Settled by research*, the bar's PRIIPs line; and in its *Implementation checks*, the three-fact grid;
- in [open-values-shell-controls.md](open-values-shell-controls.md#signed), wave 26's unsigned cases of the bar, their new copy, and the check for them;
- in [open-values-charts-type.md](open-values-charts-type.md#signed), the five-interval tick rule, amended for this chart only;
- in [charts.md](charts.md#anatomy-c2-every-chart), the grid's tick count, the x tick labels' count on wide plots and the crosshair's reach, amended for this chart only.

/yield and «Окремо» do not change.

## Renders

The live app on the seed's four assets. The 360 frames are one tall viewport, so the dock sits where the page ends. On the seed, each item's final value is /yield's Δ at «Від початку» for the same asset.

![Wave 35, /attributes, 1440, dark](renders/w35f-1440-dark.jpeg)

![Wave 35, /attributes, 1440, light](renders/w35f-1440-light.jpeg)

![Wave 35, /attributes, 360, dark](renders/w35f-360-dark.jpeg)

![Wave 35, /attributes, 360, light](renders/w35f-360-light.jpeg)

![Wave 35, /attributes, 1440, dark, English](renders/w35f-1440-dark-en.jpeg)

The edge states, on a composed account: …8976 matured and redeemed on its maturity day (its units sold, as `navigation-map.md`'s /yield check does), a fifth fund that no price has valued yet, and the placeholder.

![Wave 35, the edge states, 1440, dark](renders/w35f-edge-1440-dark.jpeg)

![Wave 35, the edge states, 1440, light](renders/w35f-edge-1440-light.jpeg)

The rounds, each sheet its variants in order. Their dashed references are the compounded ones the review overturned (see *Rejected*); the «Final» frames draw the signed reference.

1. The window, W1 to W3: [1440 dark](renders/w35s1-1440-dark.jpeg), [1440 light](renders/w35s1-1440-light.jpeg).
2. Where the bar's facts go, P1 to P4 on the bond and E1, E2 on the fund: [1440 dark](renders/w35s2-1440-dark.jpeg), [1440 light](renders/w35s2-1440-light.jpeg). Round 2, the readings of «P2 + a grey line» (G1 to G3) and «E2 + P2» (F1, F2): [1440 dark](renders/w35s2b-1440-dark.jpeg), [1440 light](renders/w35s2b-1440-light.jpeg). Round 3, the line running on toward maturity, X1 to X4: [1440 dark](renders/w35s2c-1440-dark.jpeg), [1440 light](renders/w35s2c-1440-light.jpeg).
3. How much of the panel the item keeps, A1 to A4: [1440 dark](renders/w35s3-1440-dark.jpeg), [1440 light](renders/w35s3-1440-light.jpeg). Round 2, A2's height: [1440 dark](renders/w35s3h-1440-dark.jpeg), [1440 light](renders/w35s3h-1440-light.jpeg); and the x axis's start (C0, C1) with the y scale (Y1, Y2): [1440 dark](renders/w35s3x-1440-dark.jpeg), [1440 light](renders/w35s3x-1440-light.jpeg).

## Signed

- **Place.** The chart takes the bar's place between the hero and the facts, 16 px under the hero.
- **Window and read (step 1, W1).** Since the asset's first purchase. The chart reads `GET /view/series?period=all`, the read /yield's «Від початку» makes, and /attributes has no period control. Its final value is the series' last point for the asset, the value «Окремо»'s panel ends on at «Від початку».
- **Anatomy (step 3, A2 at 120).** The panel without its title row: no key and no name, since the header names the asset.
  - A 22 px row: «з {first purchase}» / "since {first purchase}", the asset's stored first purchase, on the left and the final value on the right in the mono small role, both `muted`. Dates read as the app writes them, with their year.
  - A 120 px plot, the x axis inside it. The x axis is a time axis: each point stands at its day, not at its index.
  - The horizontal `hairline` grid on two or three lines (the owner's cap of three). The y range hugs every value the item draws, the other assets' lines included, and zero; the lines sit on the multiples of the smallest step of 1, 2 or 5 × 10ⁿ of which two or three fall inside it, zero always one of them, which reads «0 %». Where no step leaves two or three inside, the range widens to the next multiple of the smallest step that leaves three; a range with no width takes zero and one step above it.
  - Three dates on the x axis at every width, the first, the middle and the last, as dd.MM. The years stand in the period row and, for a bond, in its «Погашення» fact.
  - The other assets as 1 px `faint` lines at 60 %, out of the tooltip, as in the panel.
  - The asset's own line 2 px in its series colour, ending on the ringed dot; the 0 % line in `field-border`.
  - The glass tooltip naming its own asset alone; a tap pins it below `md`. The crosshair and the tooltip read the line's own points: the reference, the extension and its end point stay out of the tooltip, and past the line's last point nothing is read.
- **Axes (step 3, C1 and Y2).** The x axis starts on the line's first day: the first day a price values the position while it is held, which can fall after the first purchase the row names. The context lines are cut to it. The y range is the item's own, as above.
- **The expected reference.** The stored expected return a year, taken linearly, counted from 0 % on the line's first day (the owner's ruling). That is the item's own span. /yield's «проти очікуваної» column and the fund hero, which is that column's annualized figure, divide every row by the window's one span, so for an asset bought after the window opens the reference differs from both (*Metric families and windows*). The rate counts payouts: a fund's expected return includes its dividends, and a bond's is its YTM at purchase, coupons included. The line is capital gain and leaves payouts out, so an asset that pays out trails its reference by what it paid, the gap /yield's column carries too. A bond whose hero prints a derived YTM keeps the stored rate here, as that column does.
- **A bond (step 2, P2 and X3).**
  - A fourth fact, «Погашення» / "Maturity": the date, with «ще {N} {день | дні | днів}» / "{N} day left | days left" under it in the label role, `muted`. The facts become a 2 × 2 grid.
  - The x axis runs on to the maturity date, closed by a 1 px `field-border` line.
  - From the line's last point the line goes on, straight, to the reference's value on the maturity date. It is dashed 4 / 4 at 2 px in the asset's colour at 45 %, and ends on a hollow point (r4, `card` fill, a 2 px ring in the line's stroke) with its value in 11 px mono `muted` to its left.
- **A matured bond.** No extension: the axis ends on the line's last point, the line held flat after the redemption as /yield's is. The fact reads the date over «погашено» / "matured". Coupon and next coupon read «—» as before.
- **A bond whose maturity falls on or before its first purchase.** No span to run on: no extension. The fact reads the date over «погашено» from the maturity day on, and over its days left before it.
- **A position sold out.** The line holds at its proceeds after the sale, as /yield's does. The reference and a bond's extension stop on the last day the ledger held the position: nothing runs on toward a position held at 0. A bond's fact keeps its date and its days left.
- **A bond with no stored maturity.** No extension, and the fact reads «—», as an absent fact does. «дата погашення не вказана» retires with the bar.
- **A fund (step 2, E2 and F2).**
  - The reference as a dashed path from the line's first day to its last point, in the bond extension's stroke: dashed 4 / 4, 2 px, the asset's colour at 45 %.
  - The facts: «Графік виплат», «Цільова частка» and «Очікувана» / "Expected" with the stored expected return. «Перша купівля» goes, since the period row carries the date (wave 7's rule that a fact is not repeated).
  - The hero caption is «Фактична (річна)» / "Actual (ann.)" alone, and «Фактична (річна) ще не рахується» / "Actual (ann.) not counted yet" while there is no actual return.
- **No line yet,** for an asset no price has valued, a new purchase included. The row reads «з {first purchase}» and «—»; the plot's place holds «Лінія з’явиться з першою ціною.» / "The line starts with the first price.", centred, in the small role, `muted`, over a `hairline` rule. A bond's fact keeps its date and days.
- **Motion.** The panel's: 400 ms on `ease-soft`, drawn settled under reduced motion.
- **The loading placeholder.** The avatar circle, two text bars and the hero block, as before; then a 22 px row holding one bar at 30 %, and one 120 px chart block at r6 (wave 23's L2), in place of the 8 px bar.
- **Contrast.** The 45 % dashes and the context lines are decoration under the relief rule: the asset's own line carries the value, the bond's reference prints its end value, and a fund's rate is printed in its «Очікувана» fact.
- **Tokens.** The series colours, `chart-faint`, `chart-hairline`, `chart-field-border`, `chart-muted`, `chart-card` and `muted`. No token is added.
- **New copy.** «з {first purchase}» / "since {first purchase}"; «Погашення» / "Maturity"; «ще {N} {день | дні | днів}» / "{N} day left | days left"; «погашено» under the date / "matured"; «Очікувана» / "Expected"; «Фактична (річна)» / "Actual (ann.)" alone; «Фактична (річна) ще не рахується» / "Actual (ann.) not counted yet"; «Лінія з’явиться з першою ціною.» / "The line starts with the first price."

## Rejected

- **W2, the app's period with no control on /attributes.** The window would change from another screen, unseen, and the chart would measure a span the period row and the hero's «Від початку» figure do not.
- **W3, the app's period with /yield's control in the header.** A control on a read-only reference screen, and the same mismatch whenever the period is not «Від початку».
- **P1, the maturity in the "what is it" line.** The owner chose the fact.
- **P3's hatched span after today.** No product read draws a holding's return to maturity, and an empty hatched span says nothing; the owner turned the span into the line's own run toward maturity.
- **P4, one line under the chart.** It reads as the chart's footnote.
- **G1 to G3, a separate grey progress line.** The owner's reading: the chart's own coloured line is the progress, running on toward maturity.
- **X1 and X2, the extension in green.** Green is `pos`, which means gain earned; it would need a new chart alias, and X2's solid future reads as fact against the dash rule. **X4, `muted` dashes:** the owner kept the asset's colour.
- **E1 and F1.** The expected return printed only in the caption, or in the caption and the fact both.
- **The compounded reference the rounds drew.** Compounded, unlike the hero's linear annualization, and with the gap between its rate and the line unstated. The review found it; the owner ruled for the linear reference.
- **/yield's exact span for the reference.** Counted from the window's first day, a later-bought asset's reference would already stand above its line on its first day. The owner ruled for the item's own span.
- **A total-return line.** It would meet a total-return reference, but needs a new series, ends on a figure other than /yield's Δ, and parts the item from «Окремо». **No reference at all:** it loses the run toward maturity the owner asked for.
- **A1, the panel's title row.** The name would be printed a third time on one item. **A3 and A4,** the compact and micro charts: no scale to read against, and A4 drops the context lines.
- **170, 150 and 130 px.** The owner asked for a more compact item and chose 120.
- **C0, the x axis on the window's start.** An axis older than the line, under a period row that names the first purchase.
- **Y1, one y scale for every item.** The bonds' references set every item's range, and a fund's year sits in the bottom quarter.

## Settled by research

- **Since the first purchase** is how a holding's own chart is read: Ghostfolio loads a holding's history `from: dateOfFirstActivity` to today, with no range control ([portfolio.service.ts](https://github.com/ghostfolio/ghostfolio/blob/main/apps/api/src/app/portfolio/portfolio.service.ts)). The GIPS standards report a return since inception and label it with the inception date ([GIPS 2020 for firms](https://www.gipsstandards.org/wp-content/uploads/2021/03/2020_gips_standards_firms.pdf)). Products that give a holding a range of its own put the control on that holding's view (Portfolio Performance's [`SecuritiesChart.java`](https://github.com/portfolio-performance/portfolio/blob/master/name.abuchen.portfolio.ui/src/name/abuchen/portfolio/ui/views/SecuritiesChart.java); [Sharesight](https://help.sharesight.com/show_holding/)).
- **A small chart names its period and its end value** ([Tufte, *Sparkline theory and practice*](https://www.edwardtufte.com/notebook/sparkline-theory-and-practice-edward-tufte/): "there ought to be a clear indication of what the time period is"). Card-sized charts drop their legend and keep one reference line at zero (SAPUI5 `LineMicroChart`; [Carbon Charts' sparkline](https://github.com/carbon-design-system/carbon-charts/blob/main/packages/docs/src/lib/area/index.ts)).
- **Maturity stays a written fact.** PRIIPs, Delegated Regulation (EU) 2017/653, Art. 2(5)(a): "the maturity date of the PRIIP or an indication that there is no maturity date" ([EUR-Lex](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02017R0653-20230101)). Fidelity shows a bond position's maturity among its details ([bond FAQ](https://www.fidelity.com/fixed-income-bonds/faqs-bonds-maturities)).
- **The reference's rate and the line are named as different families.** GIPS defines total return as "the rate of return that includes the realized and unrealized gains and losses plus income" ([GIPS 2020 for firms](https://www.gipsstandards.org/wp-content/uploads/2021/03/2020_gips_standards_firms.pdf), glossary). A YTM and a fund's expected return are such rates; the line leaves income out and is capital gain. The record keeps the families apart, so the gap between them is stated, not hidden.

## Implementation checks

- The item reads `useSeries('all')` beside `/view`; the read is /yield's own and its cache is shared. A failed first read goes to the screen's boundary, as /yield's does.
- The reference is a pure figure in `packages/core`, from stored data: the stored expected return, the line's first day and, for a bond, its maturity. Tests pin its formula, its start at 0 % on the line's first day, and its difference from /yield's column for an asset bought after the window opens.
- A test reads an item's final value and «Окремо»'s panel value at «Від початку» for the same asset, and on the seed /yield's Δ, and holds them equal.
- The chart's x axis is numeric in time, not categorical.
- Component tests: «ще N днів» in the Ukrainian plural forms and "1 day left" in English; «погашено» on a matured bond and on one whose maturity precedes its purchase; «—» for a missing maturity; the no-line state; the fund's caption without «очікувана» and its three facts; at most three y gridlines.
- With reduced motion the chart draws settled; nothing scrolls sideways at 360.
- `placeholders.test.tsx` follows the new geometry; `attributes.test.tsx`, `attributes-ytm.test.tsx` and `attributes-next-coupon.test.ts` are re-pointed where the facts moved.
- `navigation-map.md` */attributes* states the new values.
