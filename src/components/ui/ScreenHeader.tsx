import type { ReactNode } from 'react';

/**
 * The title block every analytics screen opens with, and the one place a
 * screen-level action can sit.
 *
 * TWO BRANCHES, AND THE ACTIONLESS ONE EMITS NO WRAPPER. With actions the `mb-1` sits on
 * the row, not the `<h1>`, so the gap below the title is the same in both branches.
 *
 * THE SLOT IS ONE FLEX BOX, NOT TWO SIBLINGS OF THE TITLE. As siblings,
 * `flex-wrap` breaks `Cancel` and `Save` one at a time; wrapped together they
 * drop as a pair.
 */
export function ScreenHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  /** Omit on a read-only screen — the row itself is then never rendered. */
  actions?: ReactNode;
}) {
  return (
    <>
      {actions === undefined ? (
        <h1 tabIndex={-1} className="mb-1 text-title focus-ring-none">
          {title}
        </h1>
      ) : (
        <div className="mb-1 flex flex-wrap items-center gap-3">
          <h1 tabIndex={-1} className="text-title focus-ring-none">
            {title}
          </h1>
          <div className="ml-auto flex items-center gap-2">{actions}</div>
        </div>
      )}
      <p className="mb-[22px] text-body text-muted">{subtitle}</p>
    </>
  );
}
