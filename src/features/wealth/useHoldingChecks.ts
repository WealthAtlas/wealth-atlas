import { useEffect, useMemo, useState } from 'react';
import { HoldingCheckService, onHoldingCheckChanged } from './HoldingCheckService';

/** What Claude is being asked now. `onChange`: a check started, ended or failed, so insights may be new. */
export function useHoldingChecks(onChange: () => void) {
  const service = useMemo(() => new HoldingCheckService(), []);
  const [state, setState] = useState(() => service.getState());
  useEffect(
    () =>
      onHoldingCheckChanged(() => {
        setState(service.getState());
        onChange();
      }),
    [service, onChange]
  );
  return [service, state] as const;
}
