import { useId, type ComponentProps } from 'react';

import { useT } from '../../i18n/useT';
import { buttonVariants, type ButtonVariantProps } from './button-variants';

interface ButtonProps
  extends ComponentProps<'button'>, Omit<ButtonVariantProps, 'class' | 'className'> {}

export function Button({
  className,
  variant,
  weight,
  size,
  disabledTone,
  'aria-describedby': describedBy,
  ...props
}: ButtonProps) {
  const t = useT();
  const statusId = useId();
  const busy = Boolean(props.disabled) && disabledTone === 'busy';
  const button = (
    <button
      type="button"
      className={buttonVariants({ variant, weight, size, disabledTone, className })}
      aria-busy={busy || undefined}
      aria-describedby={
        [describedBy, busy ? statusId : undefined].filter(Boolean).join(' ') || undefined
      }
      {...props}
    />
  );
  if (!disabledTone) return button;
  return (
    <>
      {button}
      {/* Beside the button, not in it: an element under `aria-busy` may have its changes held
          (WAI-ARIA 1.2). Mounted empty whenever a tone is passed, so its words arrive as a change. */}
      <span id={statusId} role="status" className="sr-only">
        {busy ? t.loading.busy : ''}
      </span>
    </>
  );
}
