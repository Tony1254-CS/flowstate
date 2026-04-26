import { useEffect, useRef, useState } from "react";

/**
 * Returns a value that only updates after `input` has remained equal for `dwellMs`.
 * Use it to stop the UI from churning every time the cognitive state flickers.
 */
export function useStableState<T>(input: T, dwellMs = 12000): T {
  const [stable, setStable] = useState<T>(input);
  const stableRef = useRef(stable);
  stableRef.current = stable;
  const pendingRef = useRef<T>(input);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (input === stableRef.current) {
      pendingRef.current = input;
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    pendingRef.current = input;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setStable(pendingRef.current);
      timerRef.current = null;
    }, dwellMs);

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [input, dwellMs]);

  return stable;
}
