import { Card } from '../../components/ui/Card';
import type { Asset } from '@quirenote/core/types';
import { pendingChange, type PreviousQuotes } from './quotes';
import { useFormat } from '../../hooks/useFormat';
import { useTweenedNumber } from '../../hooks/useTweenedNumber';
import { useT } from '../../i18n/useT';
import { useSettings } from '../../state/settings';

/**
 * THE RAIL'S FIRST BLOCK — what this snapshot would change.
 *
 * IT NAMES THE CHANGE AND NEVER THE TOTAL: the sidebar already renders the saved
 * capital, and a live total here would be one quantity with two values on one
 * screen. The arithmetic, and the baseline trap it avoids, live in
 * `pendingChange`.
 *
 * Two states, not three: "partially filled" is not one. Assets left alone
 * contribute nothing because coalesce carries them forward unchanged, so a
 * half-filled draft is simply a smaller change.
 */
export function PendingChange({
  assets,
  units,
  drafts,
  previous,
  selectedDate,
}: {
  assets: Asset[];
  units: Record<string, number>;
  drafts: Record<string, string | undefined>;
  previous: PreviousQuotes;
  selectedDate: string;
}) {
  const f = useFormat();
  const t = useT();
  const language = useSettings((s) => s.language);
  const { sum, changed, total } = pendingChange(
    assets,
    units,
    drafts,
    previous,
    selectedDate,
    language,
  );
  // Rounded to kopiykas for the same reason the comparison is: a sum of −1e−9 is a zero the display would sign.
  const net = Math.round(sum * 100);
  // The figure tweens to its new value, as /overview's headline figures do. The sign and the tint
  // read the figure on screen, so a tween across zero never shows a gain in the loss's colour.
  const shown = useTweenedNumber(net === 0 ? 0 : sum);
  const shownNet = Math.round(shown * 100);
  const copy = t.dailyQuotes.pendingChange;

  return (
    <Card className="px-5 py-4">
      <h2 className="text-body font-semibold">{copy.label}</h2>
      {changed === 0 ? (
        <p className="mt-1.5 text-body text-muted">{copy.none}</p>
      ) : (
        <>
          {/* A NET OF ZERO IS NOT A GAIN. Two offsetting drafts are two changed rows
              worth nothing, and a signed zero in `pos` claimed otherwise; it reads plain
              and muted instead, with the count beside it still telling the truth. */}
          <p
            className={`mt-1.5 text-kpi ${
              shownNet === 0 ? 'text-muted' : shownNet > 0 ? 'text-pos' : 'text-neg'
            }`}
          >
            {shownNet === 0 ? f.money(0) : f.signedMoney(shown)}
          </p>
          <p className="mt-0.5 text-body text-muted">{copy.count(changed, total)}</p>
        </>
      )}
    </Card>
  );
}
