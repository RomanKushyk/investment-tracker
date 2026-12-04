# /portfolio: the dot marks the asset, the tag goes neutral (wave 34)

On /portfolio the yield-type tag wore its asset's colour. The tag labels a yield type, so the colour marked the wrong thing: two assets of one type wore two colours, and the asset's name wore none. The owner asked to paint the name or add a column (brief #864). The asset colours exist to label assets and tell them apart, so this wave moves the colour to the asset and gives the tag a neutral variant.

It overturns one line, which points here:

- in [palette.md](palette.md#signed), `Tag`'s place among the asset class maps.

"Text never takes a series colour" in [palette.md](palette.md#signed) stands.

## Renders

The live app on the seed's four assets. The 360 frames are one tall viewport, so the dock sits where the page ends.

![Wave 34, /portfolio, 1440, light](renders/w34f-1440-light.jpeg)

![Wave 34, /portfolio, 1440, dark](renders/w34f-1440-dark.jpeg)

![Wave 34, /portfolio, 360, light](renders/w34f-360-light.jpeg)

![Wave 34, /portfolio, 360, dark](renders/w34f-360-dark.jpeg)

The rounds, each sheet its variants in order:

1. The asset mark, today then A to C: [1440 light](renders/w34s1-1440-light.jpeg), [1440 dark](renders/w34s1-1440-dark.jpeg), [360 light](renders/w34s1-360-light.jpeg), [360 dark](renders/w34s1-360-dark.jpeg). In the tables each variant is the card repeated; in C the thin line at the card's right edge is the capture harness's scroll rail.
2. The neutral tag, N1 to N3, on step 1's pick: [1440 light](renders/w34s2-1440-light.jpeg), [1440 dark](renders/w34s2-1440-dark.jpeg), [360 light](renders/w34s2-360-light.jpeg), [360 dark](renders/w34s2-360-dark.jpeg).

## Signed

- **The asset mark at `md` and up (step 1, B).** `ColorDot`, the 10 px round mark in the slot's main, stands before the name inside the row header, 8 px from it, centred on the cell's height when the name wraps. The table gains no column and the theme no token.
- **The asset mark below `md`.** The record's `AssetAvatar`, as before. No dot is added beside the title.
- **The yield-type tag (step 2, N1).** Fill `ink` at 6 %, text `ink`. Its shape, padding, type role and words do not change. The fill is translucent, so it rides the zebra and the hover veil and stands the same step off its row on every plane.
- **`Tag`.** It gains the neutral variant and loses its four asset variants, since /portfolio was their only user. /payouts' payout variants do not change.
- **The dot on a row's planes.** A table row adds the zebra (`ink` at 3 %) and the hover veil (`ink` at 5 %) to the glass. Some slots' dots read under 3 : 1 there, as the same dots do on /overview. They rest on the relief rule of [asset-palette-parchment.md](asset-palette-parchment.md#signed): the name stands beside every dot.

## Rejected

- **A, the name painted in a new per-slot name-text token.** Today's tint-text is too faint for a name on a row's planes, so A needed sixteen new values: each main's hue and colourfulness, darkened in light and lightened in dark until the faintest plane read above 4.5 : 1. Every slot reaches it. But at one shared lightness the colours close up: olive and moss become nearly one colour, and copper and bronze near-twins, where the marks keep every pair well apart. A colour that cannot tell assets apart does not do the palette's job.
- **C, the dot in a column of its own.** It costs width in a table that already scrolls: a name and the total's label wrap to another line. It is a ninth column, a tenth in edit mode, and its content is a colour alone.
- **N2, the `hairline` token under `ink` text.** The strongest chip of the three, and the opaque plate nearly meets the row on the darkest dark plane.
- **N3, `hairline` under `muted` text.** The words read as secondary, and in light they sit only just above the text floor.
- **`muted` text on an `ink` veil.** Under 4.5 : 1 on a row's faintest plane in both themes, so it was not drawn.
- **A colour per yield type.** Out of the brief's scope: the tag was asked to lose a colour, not to gain a second coding.

## Settled by research

- **A key mark beside the label** is the common legend pattern, table cells included ([Tabler legend](https://docs.tabler.io/ui/components/legend), [Prefab Dot](https://prefab.prefect.io/docs/components/dot)), and the mark /overview and /allocation already use.
- **A label in its category's colour** is darkened when too light to read ([Datawrapper](https://www.datawrapper.de/blog/text-in-data-visualizations)); WCAG 1.4.3 sets 4.5 : 1 for text. That is the practice A followed.
- **A colour is never the only carrier** (WCAG 1.4.1), which is what a colour-only column would rest on.
- **A neutral tag** is the uncoloured default, and one tag keeps one colour wherever it appears ([GOV.UK Tag](https://design-system.service.gov.uk/components/tag/)).

## Implementation checks

- A /portfolio render test at both shells: no yield-type tag carries an asset colour class; each row header holds its slot's dot and each record its avatar; the tag carries the neutral classes and its words are unchanged.
- A contrast test: the tag's text on its own fill over the glass, the zebra and the hover veil, in both themes; and a census that no text on /portfolio takes an asset colour.
- `palette-mirror.test.ts`: `Tag.tsx` leaves the asset paint sites, and each slot's least reading counts the row's planes.
- `navigation-map.md`: /portfolio's first line follows this anatomy.
