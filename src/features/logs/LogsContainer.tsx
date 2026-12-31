import { Logger } from '@/shared/Logger';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { LogsPage } from './LogsPage';

export function LogsContainer() {
  const rows = useSyncExternalStore(Logger.onChange, Logger.rows);
  const [query, setQuery] = useState('');
  const [problemsOnly, setProblemsOnly] = useState(false);
  const [openId, setOpenId] = useState<number>();

  const shown = useMemo(() => {
    const wanted = query.trim().toLowerCase();
    return rows
      .filter(
        row =>
          (!problemsOnly || row.level !== 'info') &&
          `${row.text}\n${row.detail ?? ''}`.toLowerCase().includes(wanted)
      )
      .reverse();
  }, [rows, query, problemsOnly]);

  return (
    <LogsPage
      rows={shown}
      query={query}
      problemsOnly={problemsOnly}
      openId={openId}
      onQueryChange={setQuery}
      onProblemsOnlyChange={setProblemsOnly}
      onToggle={id => setOpenId(current => (current === id ? undefined : id))}
      onClear={Logger.clear}
    />
  );
}
