import type { ReactNode } from 'react';
import { useTheme, type ThemeMode } from '~/lib/theme';
import { cn } from '~/components/ui';

/**
 * Three glyphs drawn locally rather than taken from the shared set.
 *
 * `@/components/public/home/icons` is the public site's vocabulary — passports,
 * ministries, procedures — and has no sun, moon or display. Adding them there
 * would mean editing the other project for a control that only the admin has.
 * They are drawn to the same spec (24 viewBox, currentColor, round caps) so
 * they sit level with the shared icons beside them.
 */
function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 shrink-0"
    >
      {children}
    </svg>
  );
}

const GLYPHS: Record<ThemeMode, ReactNode> = {
  light: (
    <Glyph>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" />
    </Glyph>
  ),
  dark: (
    <Glyph>
      <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2z" />
    </Glyph>
  ),
  system: (
    <Glyph>
      <rect x="2.8" y="4.5" width="18.4" height="12" rx="1.5" />
      <path d="M9 20h6M12 16.5V20" />
    </Glyph>
  ),
};

const MODES: ReadonlyArray<{ value: ThemeMode; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Match system' },
];

/**
 * `nav` sits on the navy rail, `panel` on an ordinary card — the login screen
 * has no rail but still needs the control, because whoever is signing in at
 * night is the person who most wants the dark theme.
 */
const TONES = {
  nav: {
    frame: 'border-nav-line divide-nav-line',
    active: 'bg-nav-soft text-nav-text',
    idle: 'text-nav-muted hover:bg-nav-soft/60 hover:text-nav-text',
  },
  panel: {
    frame: 'border-line divide-line',
    active: 'bg-accent-soft text-accent',
    idle: 'text-muted hover:bg-panel-soft hover:text-heading',
  },
} as const;

export default function ThemeToggle({ tone = 'nav' }: { tone?: keyof typeof TONES }) {
  const { mode, setMode } = useTheme();
  const styles = TONES[tone];

  return (
    <div
      role="group"
      aria-label="Colour theme"
      className={cn('flex divide-x border', styles.frame)}
    >
      {MODES.map((option) => {
        const active = mode === option.value;
        return (
          <button
            key={option.value}
            type="button"
            // `aria-pressed` rather than a radiogroup: these are three buttons
            // that each do something immediately, not a value being chosen.
            aria-pressed={active}
            title={option.label}
            onClick={() => setMode(option.value)}
            className={cn(
              'flex flex-1 items-center justify-center py-1.5 transition-colors duration-150',
              active ? styles.active : styles.idle,
            )}
          >
            {GLYPHS[option.value]}
            <span className="sr-only">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
