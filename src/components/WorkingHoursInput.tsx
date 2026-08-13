import { useMemo, useState } from 'react';
import { cn, inputClass } from '~/components/ui';
import { ExtraIcon } from '~/components/icons-extra';

/**
 * A weekly opening-hours editor in the style of a Google Business profile,
 * replacing the raw JSON textarea for `directorates.working_hours`.
 *
 * The storage contract is the portal's: an array with one entry per day,
 * `{ day, from, to, note }`, where null from/to means closed. The editor keeps
 * that JSON in a hidden input under the field's real name, so the generic
 * form's FormData → Zod path is untouched — and a "JSON" toggle exposes the
 * raw text for anything the rows cannot say.
 */

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
type DayCode = (typeof DAYS)[number];

const DAY_LABELS: Record<DayCode, string> = {
  SUN: 'Sunday',
  MON: 'Monday',
  TUE: 'Tuesday',
  WED: 'Wednesday',
  THU: 'Thursday',
  FRI: 'Friday',
  SAT: 'Saturday',
};

/** Government default: Sunday–Thursday, 08:00–14:00. */
const DEFAULT_FROM = '08:00';
const DEFAULT_TO = '14:00';
const WORK_WEEK: readonly DayCode[] = ['SUN', 'MON', 'TUE', 'WED', 'THU'];

interface DayEntry {
  from: string | null;
  to: string | null;
  note: string;
}

type Week = Record<DayCode, DayEntry>;

function closedWeek(): Week {
  return Object.fromEntries(DAYS.map((day) => [day, { from: null, to: null, note: '' }])) as Week;
}

/** Missing days count as closed; unknown days are dropped rather than kept blind. */
function parseWeek(text: string): Week | null {
  const trimmed = text.trim();
  if (!trimmed) return closedWeek();
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) return null;
    const week = closedWeek();
    for (const entry of parsed) {
      if (typeof entry !== 'object' || entry === null) return null;
      const { day, from, to, note } = entry as Record<string, unknown>;
      const code = String(day ?? '').toUpperCase() as DayCode;
      if (!DAYS.includes(code)) continue;
      week[code] = {
        from: typeof from === 'string' && from ? from : null,
        to: typeof to === 'string' && to ? to : null,
        note: typeof note === 'string' ? note : '',
      };
    }
    return week;
  } catch {
    return null;
  }
}

function serializeWeek(week: Week): string {
  return JSON.stringify(
    DAYS.map((day) => ({ day, ...week[day] })),
    null,
    2,
  );
}

function TimePair({
  day,
  entry,
  onChange,
}: {
  day: DayCode;
  entry: DayEntry;
  onChange: (patch: Partial<DayEntry>) => void;
}) {
  const inverted = !!entry.from && !!entry.to && entry.from >= entry.to;
  return (
    <span className="inline-flex items-center gap-1.5">
      <label className="sr-only" htmlFor={`wh-${day}-from`}>
        {DAY_LABELS[day]} opens at
      </label>
      <input
        id={`wh-${day}-from`}
        type="time"
        value={entry.from ?? ''}
        onChange={(event) => onChange({ from: event.target.value || null })}
        className={cn(inputClass, 'w-auto px-2 py-1.5 tabular-nums', inverted && 'border-warn-text')}
      />
      <span className="text-faint">–</span>
      <label className="sr-only" htmlFor={`wh-${day}-to`}>
        {DAY_LABELS[day]} closes at
      </label>
      <input
        id={`wh-${day}-to`}
        type="time"
        value={entry.to ?? ''}
        onChange={(event) => onChange({ to: event.target.value || null })}
        className={cn(inputClass, 'w-auto px-2 py-1.5 tabular-nums', inverted && 'border-warn-text')}
      />
    </span>
  );
}

export default function WorkingHoursInput({
  name,
  initial,
  error,
}: {
  /** The stored field name; the hidden input submits under it. */
  name: string;
  initial: string;
  error?: string;
}) {
  const parsedInitial = useMemo(() => parseWeek(initial), [initial]);
  const [week, setWeek] = useState<Week>(parsedInitial ?? closedWeek());
  // Data this editor cannot represent opens in raw mode instead of being lost.
  const [rawMode, setRawMode] = useState(parsedInitial === null);
  const [rawText, setRawText] = useState(initial);
  const [rawError, setRawError] = useState<string | null>(null);

  const serialized = rawMode ? rawText : serializeWeek(week);

  const update = (day: DayCode, patch: Partial<DayEntry>) =>
    setWeek((prev) => ({ ...prev, [day]: { ...prev[day], ...patch } }));

  function leaveRawMode() {
    const parsed = parseWeek(rawText);
    if (parsed === null) {
      setRawError('This is not the expected [{"day","from","to","note"}] shape — fix it or keep editing as JSON.');
      return;
    }
    setRawError(null);
    setWeek(parsed);
    setRawMode(false);
  }

  return (
    <div className="border border-line">
      <input type="hidden" name={name} value={serialized} />

      <div className="flex flex-wrap items-center gap-2 border-b border-line-soft bg-panel-soft px-3 py-2">
        <button
          type="button"
          onClick={() => {
            const next = closedWeek();
            for (const day of WORK_WEEK) next[day] = { from: DEFAULT_FROM, to: DEFAULT_TO, note: '' };
            setWeek(next);
            setRawMode(false);
          }}
          className="border border-line bg-panel px-2 py-1 text-xs font-semibold text-body transition-colors duration-150 hover:border-accent hover:text-accent"
        >
          Sun–Thu {DEFAULT_FROM}–{DEFAULT_TO}
        </button>
        <button
          type="button"
          onClick={() => {
            setWeek(closedWeek());
            setRawMode(false);
          }}
          className="border border-line bg-panel px-2 py-1 text-xs font-semibold text-body transition-colors duration-150 hover:border-accent hover:text-accent"
        >
          Clear all
        </button>

        <button
          type="button"
          onClick={() => {
            if (rawMode) leaveRawMode();
            else {
              setRawText(serializeWeek(week));
              setRawError(null);
              setRawMode(true);
            }
          }}
          className={cn(
            'ms-auto border px-2 py-1 font-mono text-xs font-semibold transition-colors duration-150',
            rawMode
              ? 'border-accent bg-accent-soft text-accent'
              : 'border-line bg-panel text-muted hover:border-accent hover:text-accent',
          )}
        >
          {rawMode ? 'Done with JSON' : 'JSON'}
        </button>
      </div>

      {rawMode ? (
        <div className="p-3">
          <textarea
            value={rawText}
            dir="ltr"
            rows={9}
            aria-label="Working hours as JSON"
            onChange={(event) => setRawText(event.target.value)}
            className={cn(inputClass, 'font-mono text-xs')}
          />
          {rawError ? <p className="mt-1 text-xs text-danger-text">{rawError}</p> : null}
        </div>
      ) : (
        <ul className="divide-y divide-line-soft">
          {DAYS.map((day) => {
            const entry = week[day];
            const open = entry.from !== null || entry.to !== null;
            return (
              <li key={day} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
                <label className="flex w-32 shrink-0 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={open}
                    aria-label={`${DAY_LABELS[day]} open`}
                    onChange={(event) =>
                      update(
                        day,
                        event.target.checked
                          ? { from: DEFAULT_FROM, to: DEFAULT_TO }
                          : { from: null, to: null },
                      )
                    }
                    className="size-4 accent-primary"
                  />
                  <span className={cn('text-sm font-medium', open ? 'text-heading' : 'text-muted')}>
                    {DAY_LABELS[day]}
                  </span>
                </label>

                {open ? (
                  <>
                    <TimePair day={day} entry={entry} onChange={(patch) => update(day, patch)} />
                    <input
                      type="text"
                      dir="auto"
                      value={entry.note}
                      placeholder="Note (optional)"
                      aria-label={`${DAY_LABELS[day]} note`}
                      onChange={(event) => update(day, { note: event.target.value })}
                      className={cn(inputClass, 'w-auto min-w-28 flex-1 px-2 py-1.5 text-xs')}
                    />
                    <button
                      type="button"
                      title="Copy these hours to every open day"
                      aria-label={`Copy ${DAY_LABELS[day]} hours to every open day`}
                      onClick={() =>
                        setWeek((prev) => {
                          const next = { ...prev };
                          for (const code of DAYS) {
                            if (next[code].from !== null || next[code].to !== null) {
                              next[code] = { ...next[code], from: entry.from, to: entry.to };
                            }
                          }
                          return next;
                        })
                      }
                      className="p-1 text-faint transition-colors duration-150 hover:text-accent"
                    >
                      <ExtraIcon name="copy" className="size-4" />
                    </button>
                  </>
                ) : (
                  <span className="text-sm text-faint">Closed</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {error ? <p className="border-t border-line-soft px-3 py-2 text-xs text-danger-text">{error}</p> : null}
    </div>
  );
}
