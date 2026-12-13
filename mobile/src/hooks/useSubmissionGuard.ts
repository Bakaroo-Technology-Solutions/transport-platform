import { useCallback, useRef } from 'react';

/** Disabled UI updates next render; this lock closes the same-frame repeat-tap window. */
export function useSubmissionGuard() {
  const running = useRef(false);
  const begin = useCallback(() => {
    if (running.current) return false;
    running.current = true;
    return true;
  }, []);
  const end = useCallback(() => { running.current = false; }, []);
  return { begin, end };
}
