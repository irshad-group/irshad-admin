import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { Icon, type IconName } from '@/components/public/home/icons';

/**
 * The admin's shared primitives, in the public site's design language: flat
 * surfaces, square corners, hairline borders, indigo brand with gold kept for
 * the one highest-emphasis mark on a dark surface.
 *
 * Colour is named by role — `bg-panel`, `text-muted` — never by palette step,
 * so the dark theme is one override block in `styles.css` and no component
 * here carries a `dark:` variant.
 */

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export { Icon };
export type { IconName };

/* ---------------------------------------------------------------- buttons */

const BUTTON_VARIANTS = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-55',
  secondary:
    'bg-panel text-body border border-line hover:border-accent hover:text-accent disabled:text-faint disabled:hover:border-line',
  danger: 'bg-danger text-white hover:bg-danger-hover disabled:opacity-55',
  ghost: 'text-muted hover:bg-panel-soft hover:text-heading',
} as const;

export type ButtonVariant = keyof typeof BUTTON_VARIANTS;

export function buttonClass(variant: ButtonVariant = 'primary', extra?: string): string {
  return cn(
    'inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold',
    'transition-colors duration-150 disabled:cursor-not-allowed',
    BUTTON_VARIANTS[variant],
    extra,
  );
}

export function Button({
  variant = 'primary',
  className,
  ...props
}: ComponentPropsWithoutRef<'button'> & { variant?: ButtonVariant }) {
  return <button {...props} className={buttonClass(variant, className)} />;
}

/* --------------------------------------------------------------- surfaces */

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('border border-line bg-panel', className)}>{children}</div>;
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-heading">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/* ----------------------------------------------------------------- status */

const BADGE_TONES = {
  neutral: 'bg-panel-soft text-muted border-line',
  good: 'bg-success-soft text-success-text border-success-line',
  warn: 'bg-warn-soft text-warn-text border-warn-text/25',
  bad: 'bg-danger-soft text-danger-text border-danger-line',
} as const;

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: keyof typeof BADGE_TONES;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center border px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        BADGE_TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

/**
 * Colour never carries the meaning alone: the tick and the dash are readable
 * to someone who cannot tell the two hues apart.
 */
export function BoolMark({ value }: { value: unknown }) {
  const on = value === true;
  if (on) {
    return (
      <span aria-label="yes" className="inline-flex text-success-text">
        <Icon name="check" className="size-4" strokeWidth={2.4} />
      </span>
    );
  }
  return (
    <span aria-label="no" className="text-sm font-medium text-faint">
      —
    </span>
  );
}

export function Alert({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  const error = tone === 'error';
  return (
    <div
      role={error ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2.5 border px-3 py-2.5 text-sm',
        // An error that lands above the fold the editor is looking at needs a
        // beat of movement to be noticed; a success message does not.
        error
          ? 'animate-nudge border-danger-line bg-danger-soft text-danger-text'
          : 'animate-fade-in border-success-line bg-success-soft text-success-text',
      )}
    >
      <Icon name={error ? 'alert' : 'check'} className="mt-0.5 size-4" strokeWidth={2.2} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export const inputClass =
  'block w-full border border-line bg-panel px-3 py-2 text-sm text-heading transition-colors duration-150 placeholder:text-faint focus:border-accent focus:outline-none';

/* ---------------------------------------------------------------- pending */

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 px-4 py-10">
      <span className="size-4 animate-spin rounded-full border-2 border-line border-t-accent" />
      <span className="text-sm text-muted">{label}…</span>
    </div>
  );
}

/**
 * A pending list gets a table-shaped placeholder rather than a centred
 * spinner: it holds the layout still, so nothing jumps when the rows land.
 */
export function TableSkeleton({ columns, rows = 6 }: { columns: number; rows?: number }) {
  return (
    <div className="p-4" role="status" aria-label="Loading records">
      <div className="space-y-3">
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex items-center gap-4">
            {Array.from({ length: columns }, (_, column) => (
              <div
                key={column}
                className="skeleton h-4 flex-1"
                // Uneven widths read as text rather than as a grid of bars.
                style={{ maxWidth: `${[38, 24, 18, 14, 20, 16][column % 6]}%` }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('border border-line bg-panel p-4', className)} aria-hidden="true">
      <div className="skeleton h-3 w-24" />
      <div className="skeleton mt-3 h-7 w-16" />
    </div>
  );
}

/* ------------------------------------------------------------- empty / 404 */

/**
 * Empty is normal here, not an error — a directorate may have no branches, a
 * moderation queue nothing waiting. Say so plainly, and where there is one,
 * offer a route onward instead of a dead end.
 */
export function EmptyState({
  icon = 'doc',
  title,
  description,
  action,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="animate-fade-in px-6 py-12 text-center">
      <span className="mx-auto mb-3 flex size-11 items-center justify-center border border-line bg-panel-soft text-faint">
        <Icon name={icon} className="size-5" />
      </span>
      <p className="text-sm font-semibold text-heading">{title}</p>
      {description ? (
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/**
 * Shown for a signed-in citizen, an admin-only section a moderator asked for,
 * and a collection name that does not exist — the same screen in all three, so
 * the admin surface cannot be mapped by probing URLs.
 */
export function NotFoundScreen({ onSignOut }: { onSignOut?: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-6 py-12">
      <div className="animate-rise text-center">
        <span className="mx-auto mb-4 flex size-12 items-center justify-center border border-line bg-panel text-faint">
          <Icon name="shield" className="size-6" />
        </span>
        <p className="text-xs font-bold tracking-[0.16em] text-faint uppercase">404</p>
        <h1 className="mt-2 text-lg font-extrabold text-heading">Page not found</h1>
        <p className="mt-1 text-sm text-muted">
          The page you asked for does not exist, or is not yours to open.
        </p>
        {onSignOut ? (
          <button type="button" onClick={onSignOut} className={buttonClass('secondary', 'mt-6')}>
            Sign out
          </button>
        ) : null}
      </div>
    </main>
  );
}
