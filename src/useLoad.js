import { useCallback, useEffect, useRef, useState } from 'react';
import { explain } from './supabase.js';

// Unwraps a Supabase result, so a failed query lands in `error` below.
export async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

// Loads data for a page, and again when the person comes back to the tab.
// `load` must be wrapped in useCallback.
export function useLoad(load) {
  const [state, setState] = useState({ data: undefined, error: '' });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const data = await load();
      if (turn === latest.current) setState({ data, error: '' });
    } catch (e) {
      if (turn === latest.current) setState((old) => ({ ...old, error: explain(e) }));
    }
  }, [load]);

  // Changes loaded data in place. Anything still loading is older, so it is dropped.
  const patch = useCallback((change) => {
    setState((old) => {
      if (old.data === undefined) return old;
      latest.current++;
      return { ...old, data: change(old.data) };
    });
  }, []);

  useEffect(() => {
    setState({ data: undefined, error: '' });
    reload();
    window.addEventListener('focus', reload);
    return () => {
      latest.current++;
      window.removeEventListener('focus', reload);
    };
  }, [reload]);

  return { ...state, reload, patch };
}
