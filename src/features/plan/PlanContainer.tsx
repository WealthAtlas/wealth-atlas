import { useCallback, useMemo, useState } from 'react';
import { openClaude } from '@/platform/Claude';
import { InsightService } from '@/platform/InsightService';
import { hasRunnerKey } from '@/platform/Runner';
import { useNotification } from '@/ui/NotificationContext';
import { useLoaded } from '@/ui/useLoaded';
import { useSave } from '@/ui/useSave';
import { useSavedDraft } from '@/ui/useSavedDraft';
import { PlanPage } from './PlanPage';
import { isSameText, PlanService } from './PlanService';
import { PlanVersion, validatePlanVersion } from './PlanVersion';

const SUBJECT = 'investment plan';
const NO_VERSIONS: PlanVersion[] = [];

export function PlanContainer() {
  const service = useMemo(() => new PlanService(), []);
  const insightService = useMemo(() => new InsightService(), []);
  const { notify } = useNotification();
  const [isOpening, setIsOpening] = useState(false);

  const [history, reloadHistory, loading] = useLoaded(
    useCallback(() => service.history(), [service]),
    NO_VERSIONS,
    SUBJECT
  );
  const [insights] = useLoaded(
    useCallback(() => insightService.getFor('portfolio'), [insightService]),
    [],
    'insights'
  );
  // The editor follows a sync pull only while it holds no unsaved typing.
  const { draft, setDraft, isDirty, revert, reloadAndReset } = useSavedDraft(
    useCallback(async () => (await service.current())?.text ?? '', [service]),
    '',
    SUBJECT
  );
  const [note, setNote] = useState('');

  const candidate = useMemo(() => ({ createdAt: new Date(), text: draft, note }), [draft, note]);
  const changed = isDirty && !isSameText(history[0]?.text, draft);
  const issues = useMemo(
    () => (changed ? validatePlanVersion(candidate).map(issue => issue.message) : []),
    [changed, candidate]
  );

  const { isSubmitting, save } = useSave(
    useCallback(() => {
      setNote('');
      void reloadAndReset();
      void reloadHistory();
    }, [reloadAndReset, reloadHistory]),
    SUBJECT
  );

  const review = async () => {
    setIsOpening(true);
    try {
      await openClaude('wealth-review');
      notify('Claude is opening in your terminal. Keep this tab open.', 'success');
    } catch (error) {
      notify((error as Error).message, 'error');
    } finally {
      setIsOpening(false);
    }
  };

  return (
    <PlanPage
      text={draft}
      note={note}
      issues={issues}
      canSave={changed && issues.length === 0 && !isSubmitting}
      isDirty={isDirty}
      loading={loading}
      history={history}
      insights={insights}
      onTextChange={setDraft}
      onNoteChange={setNote}
      isOpeningReview={isOpening}
      onReview={hasRunnerKey() ? () => void review() : undefined}
      onSave={() => void save(() => service.save({ ...candidate, createdAt: new Date() }))}
      onRevert={() => {
        revert();
        setNote('');
      }}
    />
  );
}
