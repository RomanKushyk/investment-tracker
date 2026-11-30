import { joined, toUsd, type MoneyPart } from '@quirenote/core/money';
import { useSettings } from '../state/settings';
import { useView, useViewReady } from './queries';
import { selectCapital } from './slices';
import { useFormat } from './useFormat';
import { useFxRate } from './useFxRate';
import { useTweenedNumber } from './useTweenedNumber';

/**
 * The one capital figure, with TWO renderers — the sidebar's Total
 * capital card and the header bar. It lives here rather
 * than in either of them precisely so there is never a second derivation: both
 * read the view's capital, through this, and a change to the number is a change to one
 * function.
 *
 * Returns the PARTS, not a sentence. The sidebar joins
 * them with a middot on one line; the collapsed header at md stacks them, paints the percentage
 * by sign on a light surface, and drops the counter-currency to `muted`. A
 * pre-joined string would have forced one of the two to take the other's layout.
 *
 * UAH mode shows whole ₴ with the net percentage and the dollar total as the
 * counter-currency; USD mode flips value and counter-currency.
 * The headline number tweens whenever it changes — on the currency toggle above
 * all, but also as new data comes in. *Interaction rules*
 */
export interface CapitalCard {
  /** Headline, already tweened and formatted in the selected currency. */
  value: string;
  /** The same headline with its unit apart, for the header's display figure (K2). */
  parts: MoneyPart[];
  /** Net result as a percentage, formatted — `undefined` while there are no KPIs. */
  pct: string | undefined;
  /** The same total in the OTHER currency, formatted. */
  counter: string | undefined;
  /** The raw net percentage, so a light surface can paint it by sign. */
  net: number | undefined;
}

export function useCapitalCard(): CapitalCard {
  const f = useFormat();
  const { currency } = useSettings();
  const rate = useFxRate();
  const capital = useView(selectCapital);
  const kpis = useViewReady() ? capital : undefined;
  const total = kpis?.total ?? 0;
  const usdTotal = toUsd(total, rate);
  const tweened = useTweenedNumber(currency === 'UAH' ? total : usdTotal);

  if (!kpis) {
    return {
      value: '—',
      parts: [{ type: 'figure', value: '—' }],
      pct: undefined,
      counter: undefined,
      net: undefined,
    };
  }
  const parts = currency === 'UAH' ? f.moneyWholeParts(tweened) : f.moneyParts(tweened, 'USD');
  const value = joined(parts);
  return currency === 'UAH'
    ? {
        value,
        parts,
        pct: f.pct(kpis.net.pct),
        counter: f.money(usdTotal, 'USD'),
        net: kpis.net.pct,
      }
    : {
        value,
        parts,
        pct: f.pct(kpis.net.pct),
        counter: f.money(total),
        net: kpis.net.pct,
      };
}
