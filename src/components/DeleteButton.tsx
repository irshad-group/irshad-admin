import { useState } from 'react';
import type { CollectionDef } from '@/lib/admin/registry';
import { errorMessage } from '~/lib/pb';
import { useDeleteRecord } from '~/lib/queries';
import { Alert, buttonClass, Icon } from '~/components/ui';

/**
 * PocketBase restricts deletion to admins on most collections. A moderator sees
 * the server's actual refusal here rather than a guess made in the UI — hiding
 * the button would be presentation, and the rule is the enforcement.
 */
export default function DeleteButton({
  def,
  recordId,
  onDeleted,
}: {
  def: CollectionDef;
  recordId: string;
  onDeleted: () => void;
}) {
  const remove = useDeleteRecord(def);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <div className="space-y-2">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={buttonClass('danger')}
        >
          <Icon name="alert" className="size-4" strokeWidth={2.2} />
          Delete this {def.label.toLowerCase()}
        </button>
      </div>
    );
  }

  return (
    <div className="animate-fade-in space-y-2 border border-danger-line bg-danger-soft p-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <p className="flex items-start gap-2 text-sm font-semibold text-danger-text">
        <Icon name="alert" className="mt-0.5 size-4" strokeWidth={2.2} />
        Delete this {def.label.toLowerCase()} permanently? This cannot be undone.
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={remove.isPending}
          className={buttonClass('danger')}
          onClick={() => {
            setError(null);
            remove.mutate(recordId, {
              onSuccess: onDeleted,
              onError: (cause) =>
                setError(
                  errorMessage(
                    cause,
                    'Delete refused. Most collections allow deletion by admins only.',
                  ),
                ),
            });
          }}
        >
          {remove.isPending ? 'Deleting…' : 'Yes, delete it'}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className={buttonClass('secondary')}
        >
          Keep it
        </button>
      </div>
    </div>
  );
}
