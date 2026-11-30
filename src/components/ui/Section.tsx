import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Unnamed, so HTML-AAM maps the `<section>` to generic rather than a region landmark: the
 *  heading alone gives the structure, and a dashboard keeps its landmarks few. */
export function Section({
  icon: Icon,
  title,
  className,
  children,
}: {
  icon: LucideIcon;
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={className}>
      <h2 className="mb-2.5 flex items-center gap-2 text-body font-semibold text-ink">
        <Icon aria-hidden className="size-4 flex-none text-muted" />
        {title}
      </h2>
      {children}
    </section>
  );
}
