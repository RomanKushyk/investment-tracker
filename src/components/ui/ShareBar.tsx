import type { ColorKey } from '@quirenote/core/types';

const BG: Record<ColorKey, string> = {
  c1: 'bg-c1',
  c2: 'bg-c2',
  c3: 'bg-c3',
  c4: 'bg-c4',
  c5: 'bg-c5',
  c6: 'bg-c6',
  c7: 'bg-c7',
  c8: 'bg-c8',
};

// Segment widths transition whenever the underlying shares recompute — one
// shared tween, so the bar re-proportions rather than jumping. *Interaction
// rules*
//
// A3's 2 px gap (`charts.md` § Forms) parts segments; a zero share is skipped, or it takes a gap.
// Widths stay `pct%`: gaps overflow, flex shrinks segments in proportion, so shares and tween hold.
export function ShareBar({ segments }: { segments: { colorKey: ColorKey; pct: number }[] }) {
  return (
    <div className="flex h-3 gap-[2px] overflow-hidden rounded-[3px]">
      {segments.map((s, i) =>
        s.pct <= 0 ? null : (
          <div
            // `colorKey` alone is NOT unique once a ninth asset wraps the eight-hue
            // cycle; the position suffix keeps the keys unique, and segment order
            // is stable because assets render in `createdAt` order.
            key={`${i}-${s.colorKey}`}
            className={`h-full transition-[width] duration-300 ease-soft ${BG[s.colorKey]}`}
            style={{ width: `${s.pct}%` }}
          />
        ),
      )}
    </div>
  );
}
