# Sign-in and the signed-out pages (wave 9)

The signed-out pages (/sign-in and its steps, /apply, the refused-caller answers, the app-failure page, and privacy and terms when signed out) are the last surface in the old look: a plain page, a solid bar, a solid card. Almost everything inside the card is already ruled by the record (the sign-in surface, the bot check, password reuse, the sign-out landing and the terms step), so this wave restyles the page around it.

## Renders

These are the real pages. The address step answers a passkey challenge (the OS sheet left pending) or a password challenge, and the application is recorded. In every frame the card keeps its recorded top and nothing scrolls sideways. The bot check is the real Turnstile widget on Cloudflare's test sitekey: its red «Тільки для тестування…» strip is Cloudflare's notice for that key and does not ship.

At 1440, dark: the address step with Google on, the passkey step, the password step, /apply, the recorded application, and the page after a sign-out with Google off.

![/sign-in address step with Google on, 1440, dark](renders/w9f-address-1440-dark.jpeg)

![/sign-in passkey step, 1440, dark](renders/w9f-passkey-1440-dark.jpeg)

![/sign-in password step, 1440, dark](renders/w9f-password-1440-dark.jpeg)

![/apply, 1440, dark](renders/w9f-apply-1440-dark.jpeg)

![/apply with the application recorded, 1440, dark](renders/w9f-recorded-1440-dark.jpeg)

![/sign-in after a sign-out with Google off, 1440, dark](renders/w9f-noteNoGoogle-1440-dark.jpeg)

At 1440, light: the same five states.

![/sign-in address step with Google on, 1440, light](renders/w9f-address-1440-light.jpeg)

![/sign-in passkey step, 1440, light](renders/w9f-passkey-1440-light.jpeg)

![/sign-in password step, 1440, light](renders/w9f-password-1440-light.jpeg)

![/apply, 1440, light](renders/w9f-apply-1440-light.jpeg)

![/apply with the application recorded, 1440, light](renders/w9f-recorded-1440-light.jpeg)

At 360, dark: the same five states and the page after a sign-out with Google off.

![/sign-in address step with Google on, 360, dark](renders/w9f-address-360-dark.jpeg)

![/sign-in passkey step, 360, dark](renders/w9f-passkey-360-dark.jpeg)

![/sign-in password step, 360, dark](renders/w9f-password-360-dark.jpeg)

![/apply, 360, dark](renders/w9f-apply-360-dark.jpeg)

![/apply with the application recorded, 360, dark](renders/w9f-recorded-360-dark.jpeg)

![/sign-in after a sign-out with Google off, 360, dark](renders/w9f-noteNoGoogle-360-dark.jpeg)

At 360, light: the same five states.

![/sign-in address step with Google on, 360, light](renders/w9f-address-360-light.jpeg)

![/sign-in passkey step, 360, light](renders/w9f-passkey-360-light.jpeg)

![/sign-in password step, 360, light](renders/w9f-password-360-light.jpeg)

![/apply, 360, light](renders/w9f-apply-360-light.jpeg)

![/apply with the application recorded, 360, light](renders/w9f-recorded-360-light.jpeg)

## Signed

- **Held from the record.**
  - A bar with the mark and the language control over one top-anchored card, with the legal links under it.
    - *Amended by wave 39: the links line carries the version at its end ([Wave 39](#wave-39-the-version-under-the-card)).*
  - The card at 440 / 336, padding 28 / 22, r24, top 64 / 16.
  - Every step's content and copy.
    - *Amended by wave 40: the passkey offer gains a box under «Не зараз» ([Wave 40](#wave-40-a-box-that-stops-the-passkey-offer)).*
  - "No refusal sentence moves its button".
  - Google's button in Google's own colours.
  - No theme control on the bar.
- **Page (P2).** The signed wave-1 glow behind everything: the asset hues at their caps (dark ≤ 20 %, light × 0.7), scaled to the viewport, and down at 360. The shell's `bg-page` stays underneath. The first screen anyone sees now matches the app behind it.
  - *Overturned in light by wave 15: each light glow hue sits at its own cap (B3) ([glass-light.md](glass-light.md#signed)).*
- **Card (C2).** The wave-4 glass (`card` 80 % with `blur(30px) saturate(180%)`), with bevel and sheen, as every card, the dock and the dialogs now are.
  - *Overturned in light by wave 15: the light fill is `card` 70 %, with the lit edge ([glass-light.md](glass-light.md#signed)).*
  - *Overturned by wave 26 for dialogs: they take `card` 90 % / 92 % ([open-values-shell-controls.md](open-values-shell-controls.md#signed)).*
  - Held: 440 / 336, padding 28 / 22, r24, top 64 / 16, and the legal links under it.
    - *Amended by wave 39: the links line carries the version at its end ([Wave 39](#wave-39-the-version-under-the-card)).*
  - Turnstile and Google's button keep their own opaque fills, in their makers' colours.
  - The glass edge is drawn inset. Drawn as an outer border, it moves «Продовжити» at 360, and the record says the button never moves.
  - Over the calm glow the card reads as a tint more than glass (wave 4's finding).
- **Bar (B2).** 57 px, the wave-4/5 glass (`card` 80 % with `blur(30px) saturate(180%)`) with its hairline bottom, the same material as the portfolio's 360 bar. Its contents are held: the mark 22, «quirenote», the language control; no theme control. Only the fill and the edge change.
  - *Overturned in light by wave 15: the light fill is `card` 70 % ([glass-light.md](glass-light.md#signed)). By wave 24: the mark is a 28 plate at r7 with the «q» at 15 ([brand.md](brand.md#signed)).*
  - *Overturned by the owner on #885: the bar is dissolved into the page, as the signed-in bar is ([Implementation amendment](#implementation-amendment-the-dissolved-bar-885)).*
  - *Amended by wave 37 on /privacy and /terms: the plate and «quirenote» are one link to `/` ([legal.md](legal.md#wave-37-the-way-home-and-the-contents-arrow)).*
- **Contents.** Unchanged: every step, sentence and slot as the record has them. Fields already take the page fill (wave 8's F2).
  - *Amended by wave 40: the passkey offer gains a box under «Не зараз» ([Wave 40](#wave-40-a-box-that-stops-the-passkey-offer)).*

## Rejected

- **P1, today's plain page** (the page colour, nothing behind the card): the one screen that does not look like the signed app.
- **P3, a split page with a brand panel** (the mark at 96 px and the wordmark at 44 px in the body face, beside the card): two lockups on one screen, though the record keeps the mark in the bar, and the panel says nothing the bar doesn't.
- **C1, today's solid card:** the one card left outside the glass language.
- **C3, bevel and sheen on an opaque card** (no backdrop filter): a third material, glass-looking but not glass.
- **B1, today's solid bar with a hairline** (the page fill): over the glow it reads as a dark band, a solid band across the top of a glass page.
- **B3, a bare bar** (the mark and the language control on the glow, no fill, no hairline): if the page scrolls (a long apply page at 360), the card slides under bare controls.
  - *Overturned by the owner on #885: the bar is not sticky and scrolls away with the page, so nothing slides under it ([Implementation amendment](#implementation-amendment-the-dissolved-bar-885)).*

## Settled by research

- **A finance app may put everything behind sign-in.** NN/g: "highly personal (such as email or banking apps) are justified in raising login walls".
- **Centred card or split page** is a style choice: no source takes a position on it, and at 360 it is one column either way.
- **The glass bar** follows wave 5 (B2 + B3 for the 360 bar); **the glass card** follows waves 2/4/8; **the glow** is the signed wave-1 backdrop.
  - *Overturned for the bar by #885: the 360 bar it followed is dissolved (#722), and this bar follows it there ([Implementation amendment](#implementation-amendment-the-dissolved-bar-885)).*

## Implementation checks

- `SignedOutShell.tsx` draws today's page, bar and card.
- `boundaries.test.ts`: AppFailure in the signed-out bar.
- `privacy-ways-in` and `terms-ways-in`: the links under the card.
- No test pins the shell's background or the bar's fill today. `language-holders`, `sign-out-landing` and `field-border` are unaffected.

## Not drawn

The same shell serves these, not drawn here:

- the refused-caller answers;
- the app-failure page;
- /auth/callback;
- privacy and terms when signed out.

## Implementation amendment: the dissolved bar (#885)

The owner's ruling on #885: "unify page header. For example sign-out page hase glass header while the rest of the app has it disolved". One answer was given in its implementation.

- **The form.** The bar takes the signed-in bar's form, wave 29's J2 as #722 drew it below md ([mobile-bar-and-sheet.md](mobile-bar-and-sheet.md#implementation-amendment-the-dissolved-bar-722)): no fill, no blur, no edge and not sticky. It is a 56 px row under the top safe area, padded 0 36 from md and 0 12 below, on every page this shell serves. B2's reason, "the same material as the portfolio's 360 bar", now points here. NN/g's *Consistency and standards* asks for "the same patterns everywhere inside the system".
- **What holds.** The 28 plate lockup on the left, the language control on the right, no theme control. The card stays 64 below the bar from md and 16 below it, so with the hairline gone it rises 1 px.
- **Why B3's rejection does not apply.** It described a bar that stays put while the card slides under it. This bar is in the page's flow and scrolls away with it, as the signed-in bar does.
- **The language control's unselected label is `ink`, in this bar alone.** `muted` on the well falls under 4.5 : 1 over a light glow peak, where the band had held it above. An unselected option is operable, and WCAG 1.4.3 exempts only components "not currently operable". So the label takes `ink`, as Material 3 labels an unselected segment `onSurface`. Elsewhere the control keeps D2's `muted`, which clears on glass and on cards ([controls.md](controls.md#signed)). The knob and the 700 weight still mark the selection.
- **Contrast.** On the bare page and every glow peak, `signed-out-shell.test.ts` pins these readings, light and dark:
  - the wordmark at 4.5 : 1;
  - the plate at 3 : 1;
  - the unselected segment on its well at 4.5 : 1;
  - the selected segment on its knob at 4.5 : 1.
- **Retired.** `glass-band`, whose only wearer was this bar ([rail-and-account-foot.md](rail-and-account-foot.md#wave-29-the-floating-rail) foresaw it).

## Wave 39: the version under the card

Brief #903. The links line under the card gains the version, in the one recipe wave 39 signed for every screen. The whole wave, its research and its rejected options are in [rail-and-account-foot.md](rail-and-account-foot.md#wave-39-the-legal-links-and-the-version-while-the-rail-is-collapsed). It amends the record's "the legal links under it" in *Signed* (both lines point here).

### Renders

/sign-in at 1280 and 360, dark and light.

![/sign-in at 1280 and 360, dark and light, the version on the links line](renders/w39f2.jpeg)

### Signed

- **The line (wave 39's step 2, A3).** The links line under the card becomes «Конфіденційність» · «Умови» · `v` + the `package.json` version, one centred line at 12 / 16 in `muted`, the links underlined at offset 2, `ink` on hover, the «·» separators 8 from each side.
- **What holds.** It stays 16 under the card, on every page of this shell: /sign-in and its steps, /apply, /auth/callback, /privacy, /terms, a refused caller's answer, the terms step and the app failure. Under an answer the links keep their new tab and its spoken note. Below md each link keeps its 44 hit area.
- **The version is text, not a link.**

### Implementation checks

- #627:
  - `privacy-ways-in` and `terms-ways-in` keep their links under the card; a test reads the version on every page of the shell against `package.json`.
  - The line is `muted`, which `glow.test.ts` already pins on every bare-page plane.
  - In the chrome-devtools MCP, at 1280 and 360, both themes: one line under the card, no horizontal scroll at 360.

## Wave 40: a box that stops the passkey offer

Brief #459 (on the issue, with its amendment). The passkey offer follows every password sign-in while the account has no passkey, and «Не зараз» was remembered nowhere. The owner asked for a «Більше не питати» box on that step, owned by the account. The way back is «Створити ключ доступу» on `/profile`, which this wave draws in [rail-and-account-foot.md](rail-and-account-foot.md#wave-40-creating-a-passkey-on-profile). Three steps settled the box, drawn on the live offer step. Its step 4, a `/profile` switch, was overturned by the owner after research and replaced by that button. #460 builds the box.

It amends *Signed*'s "Every step's content and copy" and *Contents*, which both point here. Nothing else on the step changes: the title, the lead, both buttons and the outcome sentence stay as built.

### Renders

The offer at 1280, unchecked and checked in both themes, the outcome sentence shown under a checked box, and English.

![The passkey offer at 1280: dark and light, unchecked and checked, the outcome shown, and English](renders/w40f1.jpeg)

At 360, the same states.

![The passkey offer at 360: dark and light, unchecked and checked, the outcome shown](renders/w40f2.jpeg)

The rounds: [step 1, the place](renders/w40s1.jpeg); [step 2, the label](renders/w40s2.jpeg); [step 3, while «Створити ключ доступу» is busy](renders/w40s3.jpeg).

### Signed

- **Where (step 1, P1).** The box stands on its own row 12 under «Не зараз», left-aligned, with the outcome sentence under it. The buttons keep their place and their 10 gap.
- **The box.** K2 as built: 16 at r4, a 1 px `field-border` edge on `page`, and on, an `accent` fill and edge with a 10 `accent-fg` check (`controls-and-overlays.md`). It is unchecked on every arrival.
- **The label (step 2, A3).** «Більше не питати» / "Don't ask again", 12 / 16 in `ink`, 8 right of the box. It is the row's `<label>`, so a press anywhere on the row toggles the box.
- **Hit area.**
  - Below md the row is 44 tall, the label centred on the box.
  - From md the row is the label's own line, and WCAG 2.5.8's spacing exception holds: a 24 circle on the row clears «Не зараз».
- **While «Створити ключ доступу» is busy (step 3, B1).** The box stays live, as «Не зараз» does: it qualifies that button, and a dismissal is never disabled.
- **What it does.** The box is read only on «Не зараз»; «Створити ключ доступу» ignores it, since a created passkey ends the offer anyway. Its setting belongs to the account (#458).
- **Nothing moves.** Measured at 1280 and 360: checking the box, and the outcome sentence arriving, move neither button nor the box.
- **Motion.** None new: K2's `transition-control` and the check's fade; the sentence's 200 ms fade.

### Rejected

- **Step 1.**
  - P2, between the buttons (Auth0's minimal sample): «Не зараз» moves down a row, and the record's 10 gap between the buttons splits in two.
  - P3, under the lead above both buttons (Auth0's hosted screen): both buttons move down, and the box reads as a condition of «Створити ключ доступу» too.
- **Step 2.** A1, 13 body in `ink`: as loud as «Не зараз», which it qualifies. A2, 12 / 16 in `muted`: an operable control named in the secondary-text colour.
- **Step 3.** B2, aria-disabled at 70 % while busy: «Не зараз» stays pressable, so a person deciding at that moment could not tick the box first.
- **The `/profile` switch (step 4), overturned by the owner.** Of 19 products whose passkey-prompt dismissal is documented, none uses a settings-only control, and the switch did not let anyone create a passkey. The button replaces it ([rail-and-account-foot.md](rail-and-account-foot.md#wave-40-creating-a-passkey-on-profile)).

### Settled by research

- **A box, in the command area, unchecked.** Microsoft's dialog guideline: "A command area for commit buttons, including a Cancel button, and optional More options and Don't show this <item> again controls"; "Don't select the option by default". Apple's NSAlert suppression box is "unselected" by default. GOV.UK: "Do not pre-select checkbox options".
- **Under the buttons.** Apple's `showsSuppressionButton` figure and Microsoft's task dialog figure both put the box on its own left-aligned row under the commit buttons.
- **A negative label.** Microsoft's check boxes allow one exception, "Don't show this <item> again check boxes"; Apple's choice alert says "Do not ask again". In Ukrainian, Firefox ships «Не питати знову», KDE «Більше не питати» and Chromium «Більше не запитувати».
- **A permanent opt-out at all.** Repeated prompting with no permanent decline is nagging: the DSA's Art. 25(3)(b), "repeatedly requesting that the recipient of the service make a choice where that choice has already been made", and the EDPB's "Continuous prompting". Where products offer one, it sits on the prompt (Auth0, FusionAuth, GitHub).
- **A visible `<label>` bound to the box** (WCAG 3.3.2, H44): "clicking on either the label or the control will activate the control".

### Implementation checks

- #460:
  - The box is K2's `Checkbox` inside a `<label>`, after the buttons' column and before `StepAlert`. A component test shows it unchecked on arrival, that «Не зараз» with it ticked writes the setting and without it writes nothing, and that «Створити ключ доступу» never writes it.
  - The box stays enabled while `busy`.
  - `messages.ts` gains the label in both languages; `messages.test.ts` holds the parity.
  - In the chrome-devtools MCP at 1280 and 360, both themes: nothing on the step moves when the box is checked or an outcome sentence shows.
  - `navigation-map.md` *Sign-in*, «The passkey offer» and interactions 10 and 11 (the cancelled dialog's sentence now sits under the box).
  - DECISIONS: *Auth model*'s "no «not now» is remembered", *Persistence today*'s account settings, and the API's settings paragraph ("the ten fields"); `settings-copy.ts`'s comment.
- **Ship order.** #460 ships in v2.0.3 and the `/profile` button (#908) in v2.0.4, the owner's ruling: until then, an account that ticks the box has no way to a passkey.

## Перенесено

Rules of sign-in, the bot check, the first sign-in and the Google callback that no code, test or decision records.

- **The language control has no flags.** Its languages' own names, as on /settings, say what a flag would.
- **One address box for sign-in and application is refused.** It would branch on whether the address has an account and say so to anybody typing one; `/apply`'s constant answer exists to prevent that.
- **No password confirmation field.** The show toggle catches the typo a second field was for.
- **The page never compares the new password with the temporary one.** The pool's password history is the one rule; a second copy in the page could drift from it.
- **A refused new password keeps what was typed.** No refusal clears the field.
- **The app draws no edge around the bot check's frame, and owes none.** The checkbox inside it identifies the control, and WCAG 1.4.11 asks for no boundary around a control whose own content identifies it (Understanding 1.4.11, *Boundaries*).
- **The compact widget is refused.** It breaks the full-width column the fields and buttons share, and stands taller than the flexible one.
- **The card keeps its padding for the widget below md.** A narrower padding would move every auth page to fit one control.
- **No privacy line under the widget on /sign-in.** The widget carries its own «Конфіденційність» link. The privacy first layer under `/apply`'s button is the legal notice (*Legal documents*), not the widget's.
- **The passkey retry's widget slot and link fade in with its sentence,** on StepAlert's 200 ms fade.
- **The sentence on the new password's rule line fades in over 200 ms on `ease-soft`,** as the rule's own refusal does; nothing slides, since the line's height does not change.
- **The busy controls of the way in and out owe no contrast minimum at their 70 % dim.** WCAG 1.4.3 and 1.4.11 set none for an inactive component, and each is aria-disabled or disabled while it is drawn so.
- **/auth/callback is never the bar alone.** It would leave the page blank for seconds on a cold relay, with nothing saying the system is working.
- **On a sign-in's return, /auth/callback never shows the portfolio's placeholder.** A refused return would show the shell to a caller who is not signed in, then drop to /sign-in.
- **No spinner on /auth/callback.** The busy state is a word with an ellipsis.
