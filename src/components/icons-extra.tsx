import { cn } from '~/components/ui';

/**
 * Icons the admin needs beyond the shared home-page set. Same 24×24 outline
 * language, same `currentColor` contract, kept here because the shared set is
 * synced from irshad-frontend and is not ours to grow.
 *
 * All decorative — every use sits beside visible text or a labelled control —
 * so `aria-hidden` is unconditional.
 */
const PATHS = {
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  chevron: <path d="m6 9 6 6 6-6" />,
  trash: (
    <>
      <path d="M4 7h16M10 4h4M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="1.5" />
      <path d="M5.5 14.5H4.5A1.5 1.5 0 0 1 3 13V4.5A1.5 1.5 0 0 1 4.5 3H13a1.5 1.5 0 0 1 1.5 1.5v1" />
    </>
  ),
  /** The AI mark: one large four-point star with a small companion. */
  sparkle: (
    <path d="M10 3.5 11.8 8.7 17 10.5 11.8 12.3 10 17.5 8.2 12.3 3 10.5 8.2 8.7zM17.5 15l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z" />
  ),
  upload: <path d="M12 16V4.5M7.5 9 12 4.5 16.5 9M4.5 16.5v2a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-2" />,
  grip: (
    <>
      <circle cx="9" cy="6" r="1" />
      <circle cx="15" cy="6" r="1" />
      <circle cx="9" cy="12" r="1" />
      <circle cx="15" cy="12" r="1" />
      <circle cx="9" cy="18" r="1" />
      <circle cx="15" cy="18" r="1" />
    </>
  ),
  crosshair: (
    <>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2.5V7M12 17v4.5M2.5 12H7M17 12h4.5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  link: <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.7 1.7M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.7-1.7" />,
} as const;

export type ExtraIconName = keyof typeof PATHS;

export function ExtraIcon({
  name,
  className,
  strokeWidth = 1.8,
}: {
  name: ExtraIconName;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('shrink-0', className)}
    >
      {PATHS[name]}
    </svg>
  );
}
