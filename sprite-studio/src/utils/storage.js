import { useEffect, useRef, useState } from 'react';

/**
 * Persist React state into localStorage (debounced so rapid pan/zoom/drag never blocks the main thread).
 */
export function usePersistedState(key, defaultValue) {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null) return JSON.parse(saved);
    } catch {}
    return defaultValue;
  });

  const isFirstMount = useRef(true);

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify(state));
      } catch {}
    }, 250);
    return () => clearTimeout(timer);
  }, [key, state]);

  return [state, setState];
}
