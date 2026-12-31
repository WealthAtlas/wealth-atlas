import { useEffect, useState } from 'react';
import { ClaudeCheck, CheckState } from '@/platform/ClaudeCheck';

/** What Claude is being asked now. `onChange`: a check started, ended or failed, so insights may be new. */
export function useClaudeCheck<T extends { id?: number }>(
  check: ClaudeCheck<T>,
  onChange: () => void
): CheckState {
  const [state, setState] = useState(() => check.getState());
  useEffect(
    () =>
      check.onChange(() => {
        setState(check.getState());
        onChange();
      }),
    [check, onChange]
  );
  return state;
}
