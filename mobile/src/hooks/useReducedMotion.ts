import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { logClientEvent } from '@utils/clientTelemetry';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true, changed = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      changed = true;
      if (active) setReduced(value);
    });
    void Promise.resolve(AccessibilityInfo.isReduceMotionEnabled()).then(value => {
      if (active && !changed) setReduced(value !== false);
    }).catch(() => { if (active) logClientEvent('warn', 'accessibility.motion.read.failed'); });
    return () => { active = false; subscription.remove(); };
  }, []);
  return reduced;
}
