/** Small React helpers shared by all apps. */
import { useCallback, useEffect, useRef, useState } from 'react';

/** Loads data once (and on reload()), tracking loading and error. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | undefined>();
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const reload = useCallback(async () => {
    setLoading(true); setError(null);
    try { setData(await fnRef.current()); } catch (e) { setError(e); } finally { setLoading(false); }
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void reload(); }, deps);
  return { data, error, loading, reload, setData };
}

/** Polls every `intervalMs` until `done(value)` is true or `maxMs` passes (contract: 1 s, max 120 s). */
export function usePoll<T>(fn: (() => Promise<T>) | null, done: (v: T) => boolean, intervalMs = 1000, maxMs = 120_000) {
  const [value, setValue] = useState<T | undefined>();
  const [error, setError] = useState<unknown>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const doneRef = useRef(done);
  doneRef.current = done;
  const active = fn !== null;
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    const startAt = Date.now();
    const tick = async () => {
      if (stopped || !fnRef.current) return;
      try {
        const v = await fnRef.current();
        if (stopped) return;
        setValue(v);
        if (doneRef.current(v) || Date.now() - startAt > maxMs) return;
      } catch (e) { setError(e); return; }
      setTimeout(tick, intervalMs);
    };
    void tick();
    return () => { stopped = true; };
  }, [active, intervalMs, maxMs]);
  return { value, error };
}

/** Formats an ISO date-time for India. */
export const fmtDateTime = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
export const fmtDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('en-IN', { dateStyle: 'medium' });
