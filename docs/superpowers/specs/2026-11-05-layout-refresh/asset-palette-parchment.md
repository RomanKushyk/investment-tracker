# The asset palette in the parchment families (wave 33)

Wave 20's C3 shipped with #735, and the owner did not like it: they wanted the earthy, quiet feel of the old parchment set (copper, bronze, slate, graphite), a little more colourful, with every colour clearly different from every other. C3 passes the dataviz gates between neighbours in its order, but not between every pair: amber and olive, and brown and crimson, sit too close. The parchment four cannot come back as they were, because three of them are now the app's own accent, dividend and info colours, and the old copper and bronze sit too close to each other.

This wave replaces the eight values, their tints and their names. The keys, their order, the cycle and D2's anatomy are wave 20's, unchanged.

It overturns these lines, each of which points here:

- in [palette.md](palette.md#signed), C3's table, its gates line, its names and its records;
- wave 23's P1 in [loading-and-compositions.md](loading-and-compositions.md#signed);
- the light half of the series contrast floor in [charts.md](charts.md#signed) and [yield-series-shapes.md](yield-series-shapes.md#signed), beside wave 20's dark pointers.

## Renders

The live app with the seed's four assets and four cloned ones on slots 5–8, whose prices drift so the eight lines part. Each frame shows /overview, /allocation, /yield «Разом» and /attributes at 1440, then /overview's assets, /allocation and /attributes at 360, beside the «Колір» palette composed to wave 20's D2 values. The 360 dock is the app's.

![Wave 33, light](renders/w33f-light.jpeg)

![Wave 33, dark](renders/w33f-dark.jpeg)

The rounds, each sheet its variants left to right:

1. The light 3 : 1 floor, round 1, L1 to L3, light: [/overview](renders/w33s1-overview.jpeg), [/allocation](renders/w33s1-allocation.jpeg), [/yield](renders/w33s1-yield.jpeg), [/attributes](renders/w33s1-attributes.jpeg).
2. Closer to the parchment, round 2, P1 to P3: [/overview light](renders/w33s1b-overview.jpeg), [/overview dark](renders/w33s1d-overview.jpeg), [/allocation light](renders/w33s1b-allocation.jpeg), [/allocation dark](renders/w33s1d-allocation.jpeg), [/yield light](renders/w33s1b-yield.jpeg), [/attributes light](renders/w33s1b-attributes.jpeg).
3. The avatar tints, T1 to T3: [/attributes light](renders/w33s2l-attributes.jpeg), [/attributes dark](renders/w33s2d-attributes.jpeg), [/portfolio light](renders/w33s2l-portfolio.jpeg), [/portfolio dark](renders/w33s2d-portfolio.jpeg).
4. The names, N1 to N3: [light](renders/w33s3l-d2.jpeg), [dark](renders/w33s3d-d2.jpeg).

## Signed

- **The palette (step 1, P1, the parchment pair).** Eight slots, each a main, a tint, a tint-text and a label per theme. REIT is a lighter copper and Energy a dark brown, at the parchment's own hue, as the old pair stood.

  | Slot | Key | Name (uk / en) | Light: main · tint · tint-text · label | Dark: main · tint · tint-text · label |
  | --- | --- | --- | --- | --- |
  | 1 | `reit` | Мідний / Copper | `#cc793a` · `#efdccb` · `#9a4e00` · `#1c1a19` | `#ca7c68` · `#47322e` · `#db8c77` · `#1c1a19` |
  | 2 | `energy` | Бронзовий / Bronze | `#7b3e05` · `#dfd0c0` · `#884a17` · `#ffffff` | `#9b4e00` · `#3b2613` · `#cf7e41` · `#ffffff` |
  | 3 | `ovdp8976` | Сланцевий / Slate | `#00628c` · `#c6d8db` · `#00628b` · `#ffffff` | `#007baf` · `#123241` · `#3d9fd5` · `#ffffff` |
  | 4 | `ovdp6475` | Лавандовий / Lavender | `#767ec1` · `#dedde6` · `#565c9c` · `#1c1a19` | `#9289cf` · `#383549` · `#a199e0` · `#1c1a19` |
  | 5 | `c5` | Оливковий / Olive | `#5e7200` · `#d9dbbf` · `#526400` · `#ffffff` | `#898700` · `#363513` · `#a2a130` · `#1c1a19` |
  | 6 | `c6` | Трояндовий / Rose | `#de99c8` · `#f3e3e7` · `#91527f` · `#1c1a19` | `#7c497e` · `#332534` · `#b57eb7` · `#ffffff` |
  | 7 | `c7` | Патиновий / Patina | `#009987` · `#c6e3da` · `#006d60` · `#1c1a19` | `#00a998` · `#123e3b` · `#23b5a3` · `#1c1a19` |
  | 8 | `c8` | Моховий / Moss | `#a2b96f` · `#e7e9d5` · `#5a6d24` · `#1c1a19` | `#00754d` · `#123027` · `#46a378` · `#ffffff` |

  - *Overturned by the owner on #865: the Key column reads `c1` to `c8`, so slots 1–4 are `c1`, `c2`, `c3`, `c4` at these values ([The keys are ordinal](#the-keys-are-ordinal-the-owners-ruling-on-865)).*

- **The gates it passes.** Every pair of mains, not only neighbours, passes the dataviz validator (`validate_palette.js` with `pairs: 'all'`) in both themes on `card` `#f8f5ef` / `#19181a`: the lightness band, chroma ≥ 0.10, normal-vision ΔE ≥ 15 and colour-blind ΔE ≥ 8. Because every pair passes, the order is a key assignment only.
- **The relief rule, in both themes.** In light, rose and moss sit under the non-text floor on the card; in dark, bronze and slot 6. Every place an asset colour appears also names the asset, so they take the relief rule. Wave 20's "in light, none may" gives way. On the faintest plane a mark is painted on, more slots fall under the floor, as with C3; each is recorded beside the tokens.
- **The app's own colours.** No asset value equals a semantic token, and every main sits at least 5 (OKLab ΔE) from `accent`, `warn`, `pos`, `neg`, `info`, the payout colours and `logo-outline`. The owner chose 5 over 10 so the palette could stay near the parchment: at 10, the search found no set in these families.
- **The tints (step 2, T3).** Each tint is its main mixed into `card` in sRGB, 20 % in light and 26 % in dark, so a darker colour gives a darker circle and the copper pair stays apart. Each tint-text keeps its main's hue and is walked darker (light) or lighter (dark) until it holds 4.5 : 1 on its tint. A label is whichever of `#1c1a19` and `#ffffff` reads better on its main.
- **New copy (step 3, N3).** Material adjectives that agree with «колір»: Мідний, Бронзовий, Сланцевий, Лавандовий, Оливковий, Трояндовий, Патиновий, Моховий / Copper, Bronze, Slate, Lavender, Olive, Rose, Patina, Moss.
- **Held.** The keys and their order, `COLOR_KEYS`' cycle, wave 14's shapes, D2's field and palette, and the glow, payout, accent and info tokens.
  - *Overturned by the owner on #865: the keys are ordinal, `c1` to `c8`; their order and the cycle hold ([The keys are ordinal](#the-keys-are-ordinal-the-owners-ruling-on-865)).*
- **Records superseded.** C3's values, its adjacent-pairs gate and its eight names.

## Rejected

- **C3 as signed**: it fails the every-pair separation, amber and olive for colour-blind eyes, brown and crimson for everyone.
- **F as first picked, and round 1's L1, L2 and L3** (F as found; F re-tuned with only moss under the floor; every light slot at 3 : 1 with the colour-blind gap at 7.5): the owner asked for a retune closer to the parchment.
- **P2, the quietest**: copper turns rosewood and bronze khaki-brass, so neither reads as its metal.
- **P3, halfway from F**: the least move toward the parchment.
- **T1, today's tint recipe, and T2, stronger tints at one lightness**: the copper pair's circles merge, and olive's and moss's.
- **N1, material nouns** («Колір: Мідь»): a noun where «колір» wants an adjective. **N2, plain colour words**: the materials survive only in copper and bronze.

## Settled by research

- **Eight slots.** Nine and ten pass every pair only with every gate at its edge and more colour than the app's register; twelve did not pass.
- **Grey metals cannot be chart colours.** Silver, platinum, graphite and steel turn into another hue at chroma 0.10; shine is what makes a metal read, and a flat mark has none. Marks stay flat.
- **The old copper and bronze are taken.** They are the dividend and accent colours, and they sit too close to each other for the every-pair gate; the nearest pair that passes keeps their hue and splits them by lightness.

## Implementation checks

- `palette-mirror.test.ts`: the values above; the relief readings on the card and on the least plane, a closed set; a closed list of the C3 values no token keeps.
- `asset-palette.test.ts`: the gates over every pair, not neighbours; the 5 from the semantic tokens; tint-text at 4.5 per slot; the label pick.
- The chosen «Лавандовий» at 600 is measured in its 72 px cell (#13).
- `docs/DECISIONS.md` *Design pipeline* names this palette.

## The keys are ordinal: the owner's ruling on #865

On #865 the owner ruled that a key named after a holding is wrong: any asset may take slot 1, yet its key reads `reit`. The keys become ordinal, and a backup written before the rename is refused. The rulings are the signature; no colour moves, so there are no new renders.

- **The keys.** `COLOR_KEYS = [c1, c2, c3, c4, c5, c6, c7, c8]`. Slots 1–4 keep their colours and their order, wave 33's values above: `c1` was `reit`, `c2` `energy`, `c3` `ovdp8976` and `c4` `ovdp6475`. `c5…c8` keep their spelling. The cycle holds: a never-chosen asset takes `COLOR_KEYS[count % 8]`, so the 9th wraps to `c1`.
- **The tokens.** `--color-c1…c8`, each with `-tint`, `-tint-text` and `-label`, in both theme blocks, and their chart aliases `--color-chart-c1…c8` with the same suffixes. No token is named after a holding.
- **Backups, a clean break.** The backup enum and the CSV export's `colorKey` column carry `c1…c8`, and the format becomes 17. A backup written before the rename, format 16, is refused with the existing older-format message; old files are not migrated.
- **A tab on the old bundle** may fail when it meets `c1` until it reloads. *API shape* in `docs/DECISIONS.md` accepts that window.
- **Settled by research.** Mature design systems number their categorical chart slots instead of naming them: Atlassian's `color.chart.categorical.1…8`, "Follow the numbered sequence" ([Atlassian](https://atlassian.design/foundations/color/data-visualization-color)), and Calgary's `colour-chart-category-1…8` ([City of Calgary](https://summit.calgary.ca/visual-identity/colour/data-visualization-colour-palette.html)). A hue name would lie after a repaint, as a holding's name lies after a reassignment.
- **Overturned here:** in [palette.md](palette.md#signed), the cycle's key list, the four keys' spelling, the `ColorKey` union and `SERIES`, the backup line and the asset-builder check; in this file, the table's Key column and «Held»'s keys. The glow lines in [glass-light.md](glass-light.md#signed) and [shell.md](shell.md#backdrop), which named their hues by the old keys, gain the glow's own source, the `parchment-*` primitives. Each of those lines points here.
