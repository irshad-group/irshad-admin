import { useState } from 'react';
import type { DraftErrors, StepDraft } from '~/lib/procedure-editor';
import { emptyStep } from '~/lib/procedure-editor';
import { cn, inputClass } from '~/components/ui';
import { ExtraIcon } from '~/components/icons-extra';
import LangInput from '~/components/procedure/LangInput';

/**
 * The procedure's steps, edited in place as an ordered list of cards.
 *
 * Order is the list itself — drag a card by its grip or nudge it with the
 * arrows; `sort_order` numbers are derived at save time and never shown.
 * Collapsed cards read as the finished list will; a card with a validation
 * problem forces itself open.
 */

function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length) return items;
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export default function StepsSection({
  steps,
  onChange,
  onRemove,
  errors,
  onTranslateField,
  translating,
}: {
  steps: StepDraft[];
  onChange: (next: StepDraft[]) => void;
  /** Parent decides whether removal is a local drop or a deferred delete. */
  onRemove: (step: StepDraft) => void;
  errors: DraftErrors;
  onTranslateField: (key: string) => void;
  translating: boolean;
}) {
  const [openKeys, setOpenKeys] = useState<Set<string>>(new Set());
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  const stepErrors = (step: StepDraft) => ({
    title: {
      ar: errors[`step.${step.key}.title.ar`],
      en: errors[`step.${step.key}.title.en`],
    },
    save: errors[`step.${step.key}.save`],
  });

  const isOpen = (step: StepDraft) => {
    const e = stepErrors(step);
    return openKeys.has(step.key) || !!e.title.ar || !!e.title.en || !!e.save;
  };

  const toggle = (step: StepDraft) =>
    setOpenKeys((prev) => {
      const next = new Set(prev);
      if (isOpen(step)) next.delete(step.key);
      else next.add(step.key);
      return next;
    });

  const update = (key: string, patch: Partial<StepDraft>) =>
    onChange(steps.map((step) => (step.key === key ? { ...step, ...patch } : step)));

  function addStep() {
    const step = emptyStep();
    onChange([...steps, step]);
    setOpenKeys((prev) => new Set(prev).add(step.key));
  }

  function handleDrop(targetIndex: number) {
    if (dragKey === null) return;
    const from = steps.findIndex((step) => step.key === dragKey);
    if (from !== -1) onChange(moveItem(steps, from, targetIndex));
    setDragKey(null);
    setDropIndex(null);
  }

  return (
    <div>
      <ol className="space-y-2">
        {steps.map((step, index) => {
          const open = isOpen(step);
          const e = stepErrors(step);
          return (
            <li
              key={step.key}
              onDragOver={(event) => {
                if (dragKey === null) return;
                event.preventDefault();
                setDropIndex(index);
              }}
              onDrop={(event) => {
                event.preventDefault();
                handleDrop(index);
              }}
              className={cn(
                'border border-line bg-panel',
                dragKey === step.key && 'opacity-50',
                dropIndex === index && dragKey !== step.key && 'border-accent',
              )}
            >
              <div className="flex items-center gap-2 px-2 py-2">
                <span
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move';
                    setDragKey(step.key);
                  }}
                  onDragEnd={() => {
                    setDragKey(null);
                    setDropIndex(null);
                  }}
                  title="Drag to reorder"
                  className="cursor-grab text-faint hover:text-muted"
                >
                  <ExtraIcon name="grip" className="size-4" />
                </span>

                <span className="flex size-6 shrink-0 items-center justify-center bg-panel-soft text-xs font-bold text-muted tabular-nums">
                  {index + 1}
                </span>

                <button
                  type="button"
                  onClick={() => toggle(step)}
                  aria-expanded={open}
                  className="flex min-w-0 flex-1 items-center gap-2 text-start"
                >
                  <span dir="auto" className={cn('truncate text-sm', step.title.ar ? 'text-heading' : 'text-faint')}>
                    {step.title.ar || step.title.en || 'Untitled step'}
                  </span>
                  {!step.enabled ? (
                    <span className="shrink-0 border border-line bg-panel-soft px-1.5 text-[10px] font-bold text-muted uppercase">
                      hidden
                    </span>
                  ) : null}
                  <ExtraIcon
                    name="chevron"
                    className={cn('ms-auto size-4 shrink-0 text-faint transition-transform duration-150', open && 'rotate-180')}
                  />
                </button>

                <span className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onChange(moveItem(steps, index, index - 1))}
                    disabled={index === 0}
                    aria-label="Move step up"
                    className="p-1 text-muted transition-colors duration-150 hover:text-heading disabled:opacity-30"
                  >
                    <ExtraIcon name="chevron" className="size-4 rotate-180" strokeWidth={2.2} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange(moveItem(steps, index, index + 1))}
                    disabled={index === steps.length - 1}
                    aria-label="Move step down"
                    className="p-1 text-muted transition-colors duration-150 hover:text-heading disabled:opacity-30"
                  >
                    <ExtraIcon name="chevron" className="size-4" strokeWidth={2.2} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(step)}
                    aria-label="Remove step"
                    className="p-1 text-muted transition-colors duration-150 hover:text-danger"
                  >
                    <ExtraIcon name="trash" className="size-4" />
                  </button>
                </span>
              </div>

              {open ? (
                <div className="space-y-4 border-t border-line-soft px-3 py-3">
                  {e.save ? <p className="text-xs font-semibold text-danger-text">{e.save}</p> : null}
                  <LangInput
                    label="Step title"
                    required
                    value={step.title}
                    onChange={(next) => update(step.key, { title: next })}
                    onTranslate={() => onTranslateField(`s.${step.key}.title`)}
                    translating={translating}
                    errors={e.title}
                  />
                  <LangInput
                    label="Description"
                    kind="editor"
                    value={step.description}
                    onChange={(next) => update(step.key, { description: next })}
                    onTranslate={() => onTranslateField(`s.${step.key}.description`)}
                    translating={translating}
                  />
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <div>
                      <label htmlFor={`step-url-${step.key}`} className="mb-1 block text-sm font-medium text-body">
                        External link
                      </label>
                      <input
                        id={`step-url-${step.key}`}
                        type="url"
                        dir="ltr"
                        value={step.url}
                        placeholder="https://…"
                        onChange={(event) => update(step.key, { url: event.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <label className="flex items-center gap-2 self-end pb-2 text-sm text-body">
                      <input
                        type="checkbox"
                        checked={step.enabled}
                        onChange={(event) => update(step.key, { enabled: event.target.checked })}
                        className="size-4 accent-primary"
                      />
                      Published
                    </label>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>

      <button
        type="button"
        onClick={addStep}
        className={cn(
          'mt-3 flex w-full items-center justify-center gap-2 border border-dashed border-line px-3 py-2.5',
          'text-sm font-semibold text-muted transition-colors duration-150 hover:border-accent hover:text-accent',
        )}
      >
        <span aria-hidden="true" className="text-base leading-none">
          +
        </span>
        Add step
      </button>
    </div>
  );
}
