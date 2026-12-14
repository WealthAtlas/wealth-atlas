import { useCallback, useMemo, useState } from 'react';
import { SecretService } from '@/platform/SecretService';
import { validateSecretName } from '@/shared/Settings';
import { useConfirmDelete } from '@/ui/useConfirmDelete';
import { useLoaded } from '@/ui/useLoaded';
import { useSave } from '@/ui/useSave';
import { SecretSettingsView } from './SecretSettingsView';

const NO_NAMES: string[] = [];
const BLANK = { name: '', value: '' };

export function SecretSettingsContainer() {
  const service = useMemo(() => new SecretService(), []);
  const [names, reload] = useLoaded(
    useCallback(() => service.names(), [service]),
    NO_NAMES,
    'secrets'
  );
  const [draft, setDraft] = useState(BLANK);
  const [confirmDelete, deleteDialog] = useConfirmDelete();
  const { isSubmitting, save } = useSave(
    useCallback(() => {
      setDraft(BLANK);
      void reload();
    }, [reload]),
    'secret'
  );
  const { isSubmitting: isRemoving, save: remove } = useSave(
    useCallback(() => void reload(), [reload]),
    'secret'
  );

  return (
    <>
      <SecretSettingsView
        names={names}
        name={draft.name}
        value={draft.value}
        nameError={draft.name ? validateSecretName(draft.name) : undefined}
        replaces={names.includes(draft.name)}
        isSaving={isSubmitting || isRemoving}
        onNameChange={name => setDraft(current => ({ ...current, name }))}
        onValueChange={value => setDraft(current => ({ ...current, value }))}
        onSave={() => void save(() => service.set(draft.name, draft.value))}
        onDelete={name =>
          confirmDelete(
            `Delete ${name}?`,
            `Scripts that read secrets.${name} will stop working.`,
            () => void remove(() => service.remove(name))
          )
        }
      />
      {deleteDialog}
    </>
  );
}
