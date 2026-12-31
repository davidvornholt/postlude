import { useEffect, useState } from 'react';

/** Whether something has been going on for longer than it should take. */
export const useSlow = (active: boolean, afterMs: number): boolean => {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) {
      return;
    }
    const timer = setTimeout(() => setSlow(true), afterMs);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [active, afterMs]);
  return active && slow;
};
