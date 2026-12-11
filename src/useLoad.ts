import { useCallback, useEffect, useRef, useState } from 'react';
import { messageOf } from './api';

type Loaded<T> = {
  data: T | null;
  error: string | null;
  /** Runs it again. The old data stays up meanwhile. */
  reload: () => void;
  setData: (next: T) => void;
};

/** Loads something when the screen opens, and again when `key` changes. An
 * answer that arrives after a newer request, or after leaving, is dropped. */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, key: string): Loaded<T> {
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null }>({
    key,
    data: null,
    error: null,
  });
  const [turn, setTurn] = useState(0);
  const latest = useRef(load);
  latest.current = load;

  useEffect(() => {
    const abort = new AbortController();
    latest.current(abort.signal).then(
      (data) => !abort.signal.aborted && setState({ key, data, error: null }),
      (error) =>
        !abort.signal.aborted &&
        setState((old) => ({
          key,
          data: old.key === key ? old.data : null,
          error: messageOf(error),
        })),
    );
    return () => abort.abort();
  }, [key, turn]);

  const reload = useCallback(() => setTurn((n) => n + 1), []);
  const setData = useCallback((data: T) => setState({ key, data, error: null }), [key]);
  const current = state.key === key ? state : { data: null, error: null };
  return { data: current.data, error: current.error, reload, setData };
}
