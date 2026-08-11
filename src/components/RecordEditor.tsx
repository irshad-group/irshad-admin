import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import type { CollectionDef } from '@/lib/admin/registry';
import { useContentLocale } from '~/lib/content-locale';
import { localized } from '~/lib/i18n';
import type { AdminRecord } from '~/lib/queries';
import DeleteButton from '~/components/DeleteButton';
import EntityForm from '~/components/EntityForm';
import RecordDetails from '~/components/RecordDetails';
import { Alert, buttonClass, Card, PageHeader } from '~/components/ui';

function headingFor(def: CollectionDef, record: AdminRecord | null, locale: 'en' | 'ar' | 'ku') {
  if (!record) return `New ${def.label.toLowerCase()}`;
  const title = def.titleTranslatable
    ? localized(record, def.titleField, locale)
    : String(record[def.titleField] ?? '');
  return title || `Edit ${def.label.toLowerCase()}`;
}

export default function RecordEditor({
  def,
  record,
}: {
  def: CollectionDef;
  record: AdminRecord | null;
}) {
  const navigate = useNavigate();
  const { locale } = useContentLocale();
  const [flash, setFlash] = useState<string | null>(null);

  const backToList = () => void navigate({ to: '/$collection', params: { collection: def.name } });

  return (
    <>
      <PageHeader
        title={headingFor(def, record, locale)}
        description={record ? undefined : def.description}
        actions={
          <Link
            to="/$collection"
            params={{ collection: def.name }}
            className={buttonClass('secondary')}
          >
            Back
          </Link>
        }
      />

      {/* Everything the registry does not expose as a field — the body of a
          contact message, the citizen's email — so a triage screen is readable. */}
      {record && !def.canCreate ? <RecordDetails def={def} record={record} /> : null}

      {flash ? (
        <div className="mb-4">
          <Alert tone="success">{flash}</Alert>
        </div>
      ) : null}

      <Card className="p-6">
        <EntityForm
          // Remounting on the record's new `updated` stamp resets the file
          // inputs and redraws the attachment list from what was actually saved.
          key={record ? `${record.id}:${String(record.updated ?? '')}` : 'new'}
          def={def}
          record={record}
          onCancel={backToList}
          onSaved={(saved, created) => {
            if (created) {
              void navigate({
                to: '/$collection/$id',
                params: { collection: def.name, id: saved.id },
              });
              return;
            }
            setFlash('Saved.');
          }}
        />
      </Card>

      {record && def.canDelete ? (
        <div className="mt-6 border-t border-line pt-6">
          <DeleteButton def={def} recordId={record.id} onDeleted={backToList} />
        </div>
      ) : null}
    </>
  );
}
